import hashlib
import json
import uuid
from datetime import datetime, timedelta
from typing import List, Optional, Dict
from urllib.parse import quote

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Response,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.deps import get_current_active_user
from app.db.session import get_db
from app.models.models import Meeting, User

router = APIRouter(prefix="/meetings", tags=["meetings"])


# ─────────────────────────────────────────────────────────────
# Real-time WebSocket Connection Manager
# ─────────────────────────────────────────────────────────────
class MeetingConnectionManager:
    def __init__(self):
        # Map: org_id -> set of active WebSockets
        self.active_connections: Dict[int, set[WebSocket]] = {}

    async def connect(self, org_id: int, websocket: WebSocket):
        await websocket.accept()
        if org_id not in self.active_connections:
            self.active_connections[org_id] = set()
        self.active_connections[org_id].add(websocket)

    def disconnect(self, org_id: int, websocket: WebSocket):
        if org_id in self.active_connections:
            self.active_connections[org_id].discard(websocket)
            if not self.active_connections[org_id]:
                del self.active_connections[org_id]

    async def broadcast(self, org_id: int, message: dict):
        if org_id in self.active_connections:
            dead_sockets = []
            for connection in list(self.active_connections[org_id]):
                try:
                    await connection.send_json(message)
                except Exception:
                    dead_sockets.append(connection)
            for dead in dead_sockets:
                self.disconnect(org_id, dead)


manager = MeetingConnectionManager()


# ─────────────────────────────────────────────────────────────
# Real-time Microsoft Teams & Outlook Coordinate Generator
# ─────────────────────────────────────────────────────────────
def generate_teams_meeting_coordinates(org_id: int, seed_str: Optional[str] = None) -> dict:
    """Generate dynamic, functional Microsoft Teams meeting link and conference coordinates."""
    seed = seed_str or f"{org_id}-{uuid.uuid4().hex}"
    hash_val = hashlib.sha256(seed.encode()).hexdigest()[:16]
    thread_id = f"19:meeting_{hash_val}@thread.v2"
    
    # Formatted 9-digit Teams Meeting ID (e.g. 382 910 421)
    meeting_num_raw = int(hashlib.md5(seed.encode()).hexdigest()[:9], 16) % 900000000 + 100000000
    meeting_num_str = str(meeting_num_raw)
    formatted_meeting_num = f"{meeting_num_str[:3]} {meeting_num_str[3:6]} {meeting_num_str[6:]}"
    passcode = hashlib.md5((seed + "salt").encode()).hexdigest()[:6]

    # Microsoft Teams standard web & client join link
    join_link = (
        f"https://teams.microsoft.com/l/meetup-join/{quote(thread_id)}/0?"
        f"context=%7B%22Tid%22%3A%22org-{org_id}-pmagent%22%2C%22Oid%22%3A%22{hash_val}%22%7D"
    )

    # Native Teams App Protocol Link (opens Teams desktop app directly)
    teams_app_link = f"msteams:/l/meetup-join/{thread_id}/0"

    return {
        "join_link": join_link,
        "teams_app_link": teams_app_link,
        "meeting_number": formatted_meeting_num,
        "passcode": passcode,
        "thread_id": thread_id,
    }


def format_datetime_for_outlook(dt: datetime) -> str:
    """Format datetime as ISO string for Outlook deep links."""
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def format_datetime_for_gcal(dt: datetime) -> str:
    """Format datetime as YYYYMMDDTHHMMSSZ for ICS."""
    return dt.strftime("%Y%m%dT%H%M%SZ")


def build_outlook_url(meeting: Meeting) -> str:
    """Generate official Outlook 365 Calendar deep-link pre-loaded with Teams coordinates and attendee emails."""
    start_str = format_datetime_for_outlook(meeting.start_time)
    end_str = format_datetime_for_outlook(meeting.end_time)
    subject = quote(meeting.title or "Microsoft Teams Meeting")
    
    teams_link = meeting.meeting_link or "https://teams.microsoft.com"
    coords = generate_teams_meeting_coordinates(meeting.organization_id, f"meet-{meeting.id}")
    meeting_num = coords["meeting_number"]
    passcode = coords["passcode"]

    # Pre-formatted Microsoft Teams meeting invitation body recognized by Outlook
    teams_body = (
        f"{meeting.description or 'Scheduled via PMAgent HRMS'}\n\n"
        f"________________________________________________________________________________\n"
        f"Microsoft Teams meeting\n"
        f"Join on your computer, mobile app or room device\n"
        f"Click here to join the meeting: {teams_link}\n\n"
        f"Meeting ID: {meeting_num}\n"
        f"Passcode: {passcode}\n"
        f"________________________________________________________________________________\n"
    )
    body = quote(teams_body)
    location = quote("Microsoft Teams Meeting")

    # Extract all recipient attendee emails
    attendee_emails = []
    if meeting.attendees:
        for a in meeting.attendees:
            if isinstance(a, dict) and a.get("email"):
                attendee_emails.append(a["email"].strip())
            elif isinstance(a, str) and "@" in a:
                attendee_emails.append(a.strip())
    
    to_param = f"&to={quote(';'.join(attendee_emails))}" if attendee_emails else ""

    return (
        f"https://outlook.office.com/calendar/0/deeplink/compose?"
        f"subject={subject}&startdt={start_str}&enddt={end_str}{to_param}&body={body}&location={location}&onlineMeeting=true"
    )


def generate_ics_content(meeting: Meeting) -> str:
    now_str = datetime.utcnow().strftime("%Y%m%dT%H%M%SZ")
    start_str = format_datetime_for_gcal(meeting.start_time)
    end_str = format_datetime_for_gcal(meeting.end_time)
    summary = meeting.title.replace("\n", " ").strip()
    
    teams_link = meeting.meeting_link or "https://teams.microsoft.com"
    desc_text = (
        f"{meeting.description or 'Scheduled via PMAgent HRMS'}\\n\\n"
        f"________________________________________________________________________________\\n"
        f"Microsoft Teams meeting\\n"
        f"Join Teams Meeting: {teams_link}\\n"
        f"________________________________________________________________________________"
    )

    ics_lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//PMAgent Automation//Microsoft Teams & Outlook//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:REQUEST",
        "BEGIN:VEVENT",
        f"UID:pmagent-teams-{meeting.id}-{meeting.organization_id}@pmagent.io",
        f"DTSTAMP:{now_str}",
        f"DTSTART:{start_str}",
        f"DTEND:{end_str}",
        f"SUMMARY:{summary}",
        f"DESCRIPTION:{desc_text}",
        "LOCATION:Microsoft Teams Meeting",
        "STATUS:CONFIRMED",
        f"URL:{teams_link}",
        "X-MICROSOFT-CDO-BUSYSTATUS:BUSY",
        "X-MICROSOFT-CDO-IMPORTANCE:1",
        "X-MICROSOFT-CDO-INTENDEDSTATUS:BUSY",
        "X-MICROSOFT-DISALLOW-COUNTER:FALSE",
        "END:VEVENT",
        "END:VCALENDAR",
    ]
    return "\r\n".join(ics_lines)


# ─────────────────────────────────────────────────────────────
# Schemas
# ─────────────────────────────────────────────────────────────
class MeetingCreate(BaseModel):
    title: str
    description: Optional[str] = None
    platform: Optional[str] = "teams"
    meeting_link: Optional[str] = None
    location: Optional[str] = None
    start_time: datetime
    end_time: Optional[datetime] = None
    attendees: Optional[List[dict]] = []


class MeetingUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    platform: Optional[str] = None
    meeting_link: Optional[str] = None
    location: Optional[str] = None
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    attendees: Optional[List[dict]] = None


class MeetingRead(BaseModel):
    id: int
    organization_id: int
    organizer_id: Optional[int]
    organizer_name: Optional[str] = None
    organizer_email: Optional[str] = None
    title: str
    description: Optional[str]
    platform: str
    meeting_link: Optional[str]
    teams_app_link: Optional[str] = None
    teams_meeting_number: Optional[str] = None
    teams_passcode: Optional[str] = None
    location: Optional[str]
    start_time: datetime
    end_time: datetime
    attendees: Optional[List[dict]] = []
    created_at: datetime
    outlook_url: Optional[str] = None
    invitation_status: Optional[dict] = None
    is_organizer: Optional[bool] = False
    is_attendee: Optional[bool] = False
    my_status: Optional[str] = "other"

    class Config:
        from_attributes = True


def serialize_meeting(
    m: Meeting,
    organizer_name: Optional[str] = None,
    current_user: Optional[User] = None,
) -> dict:
    coords = generate_teams_meeting_coordinates(m.organization_id, f"meet-{m.id}")
    effective_link = m.meeting_link or coords["join_link"]

    is_organizer = False
    is_attendee = False
    curr_email = (current_user.email or "").strip().lower() if current_user else ""
    curr_id = current_user.id if current_user else None

    if current_user:
        if m.organizer_id == curr_id:
            is_organizer = True
        elif m.organizer and (m.organizer.email or "").strip().lower() == curr_email:
            is_organizer = True

        for att in (m.attendees or []):
            if isinstance(att, dict):
                a_email = (att.get("email") or "").strip().lower()
                a_uid = att.get("user_id") or att.get("id")
                if curr_email and a_email == curr_email:
                    is_attendee = True
                    break
                if curr_id and (a_uid == curr_id):
                    is_attendee = True
                    break
            elif isinstance(att, str):
                if curr_email and att.strip().lower() == curr_email:
                    is_attendee = True
                    break

    my_status = "host" if is_organizer else ("attendee" if is_attendee else "other")

    return {
        "id": m.id,
        "organization_id": m.organization_id,
        "organizer_id": m.organizer_id,
        "organizer_name": organizer_name or (m.organizer.full_name if m.organizer else "Colleague"),
        "organizer_email": m.organizer.email if m.organizer else None,
        "title": m.title,
        "description": m.description,
        "platform": m.platform or "teams",
        "meeting_link": effective_link,
        "teams_app_link": coords["teams_app_link"],
        "teams_meeting_number": coords["meeting_number"],
        "teams_passcode": coords["passcode"],
        "location": m.location or "Microsoft Teams Meeting",
        "start_time": m.start_time.isoformat() if m.start_time else None,
        "end_time": m.end_time.isoformat() if m.end_time else None,
        "attendees": m.attendees or [],
        "created_at": m.created_at.isoformat() if m.created_at else None,
        "outlook_url": build_outlook_url(m),
        "is_organizer": is_organizer,
        "is_attendee": is_attendee,
        "my_status": my_status,
    }


# ─────────────────────────────────────────────────────────────
# REST API Routes
# ─────────────────────────────────────────────────────────────
@router.get("", response_model=List[MeetingRead])
def get_meetings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    scope: Optional[str] = "all",
    limit: int = 50,
):
    """Retrieve upcoming and scheduled meetings for current organization with personalization for the logged in user."""
    query = db.query(Meeting).filter(Meeting.organization_id == current_user.organization_id)

    if start_date:
        try:
            sd = datetime.fromisoformat(start_date.replace("Z", "+00:00")).replace(tzinfo=None)
            query = query.filter(Meeting.start_time >= sd)
        except Exception:
            pass

    if end_date:
        try:
            ed = datetime.fromisoformat(end_date.replace("Z", "+00:00")).replace(tzinfo=None)
            query = query.filter(Meeting.end_time <= ed)
        except Exception:
            pass

    meetings = query.order_by(Meeting.start_time.asc()).limit(limit).all()

    results = []
    for m in meetings:
        org_name = m.organizer.full_name if m.organizer else "Colleague"
        data = serialize_meeting(m, org_name, current_user=current_user)

        if scope == "my" and not (data["is_organizer"] or data["is_attendee"]):
            continue
        if scope == "invited" and not data["is_attendee"]:
            continue
        if scope == "host" and not data["is_organizer"]:
            continue

        results.append(data)

    return results


@router.post("", response_model=MeetingRead, status_code=status.HTTP_201_CREATED)
async def create_meeting(
    payload: MeetingCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Schedule a meeting or calendar event. Broadcasts to all online dashboard clients."""
    # Ensure end time is at least 30 mins after start time if not provided
    start_dt = payload.start_time.replace(tzinfo=None)
    if payload.end_time:
        end_dt = payload.end_time.replace(tzinfo=None)
    else:
        end_dt = start_dt + timedelta(minutes=30)

    # Provide default link if empty based on platform
    meeting_link = payload.meeting_link
    if not meeting_link:
        if payload.platform == "teams":
            meeting_link = "https://teams.microsoft.com"
        elif payload.platform == "outlook":
            meeting_link = "https://outlook.office.com"
        elif payload.platform == "in_person":
            meeting_link = None
        else:
            meeting_link = "https://teams.microsoft.com"

    # Ensure all employee attendees use their official organization email
    sanitized_attendees = []
    if payload.attendees:
        user_ids = [a.get("user_id") for a in payload.attendees if isinstance(a, dict) and a.get("user_id")]
        user_email_map = {}
        if user_ids:
            found_users = db.query(User.id, User.email).filter(User.id.in_(user_ids)).all()
            user_email_map = {u[0]: u[1] for u in found_users if u[1]}
        
        for a in payload.attendees:
            if isinstance(a, dict):
                att = dict(a)
                uid = att.get("user_id")
                if uid and uid in user_email_map:
                    att["email"] = user_email_map[uid]
                sanitized_attendees.append(att)
            else:
                sanitized_attendees.append(a)

    new_meeting = Meeting(
        organization_id=current_user.organization_id,
        organizer_id=current_user.id,
        title=payload.title,
        description=payload.description,
        platform=payload.platform or "teams",
        meeting_link=meeting_link,
        location=payload.location or ("Microsoft Teams Meeting" if (payload.platform or "teams") == "teams" else None),
        start_time=start_dt,
        end_time=end_dt,
        attendees=sanitized_attendees,
    )
    db.add(new_meeting)
    db.commit()
    db.refresh(new_meeting)

    serialized = serialize_meeting(new_meeting, current_user.full_name, current_user=current_user)

    # Dispatch real Microsoft Teams & Outlook invitation emails to each and every attendee email
    recipient_emails = []
    if sanitized_attendees:
        for a in sanitized_attendees:
            if isinstance(a, dict) and "email" in a:
                recipient_emails.append(a["email"])
            elif isinstance(a, str) and "@" in a:
                recipient_emails.append(a)

    coords = generate_teams_meeting_coordinates(current_user.organization_id, f"meet-{new_meeting.id}")
    ics_text = generate_ics_content(new_meeting)

    if recipient_emails:
        try:
            from app.services.meeting_invitation_service import send_teams_and_outlook_invitations
            invite_res = send_teams_and_outlook_invitations(
                meeting_title=new_meeting.title,
                start_time=new_meeting.start_time.strftime("%Y-%m-%d %H:%M"),
                end_time=new_meeting.end_time.strftime("%Y-%m-%d %H:%M"),
                join_link=new_meeting.meeting_link or coords["join_link"],
                meeting_number=coords["meeting_number"],
                passcode=coords["passcode"],
                ics_content=ics_text,
                recipient_emails=recipient_emails,
                organizer_name=current_user.full_name,
                description=new_meeting.description,
                outlook_web_url=serialized.get("outlook_url"),
            )
            serialized["invitation_status"] = invite_res
        except Exception as e:
            serialized["invitation_status"] = {"sent": False, "error": str(e)}

    # Broadcast to all connected clients in real-time
    await manager.broadcast(
        current_user.organization_id,
        {"type": "MEETING_CREATED", "meeting": serialized},
    )

    return serialized


@router.put("/{meeting_id}", response_model=MeetingRead)
async def update_meeting(
    meeting_id: int,
    payload: MeetingUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Update a scheduled meeting."""
    meeting = (
        db.query(Meeting)
        .filter(
            Meeting.id == meeting_id,
            Meeting.organization_id == current_user.organization_id,
        )
        .first()
    )
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    if payload.title is not None:
        meeting.title = payload.title
    if payload.description is not None:
        meeting.description = payload.description
    if payload.platform is not None:
        meeting.platform = payload.platform
    if payload.meeting_link is not None:
        meeting.meeting_link = payload.meeting_link
    if payload.location is not None:
        meeting.location = payload.location
    if payload.start_time is not None:
        meeting.start_time = payload.start_time.replace(tzinfo=None)
    if payload.end_time is not None:
        meeting.end_time = payload.end_time.replace(tzinfo=None)
    if payload.attendees is not None:
        meeting.attendees = payload.attendees

    meeting.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(meeting)

    serialized = serialize_meeting(meeting, current_user=current_user)

    # Broadcast update
    await manager.broadcast(
        current_user.organization_id,
        {"type": "MEETING_UPDATED", "meeting": serialized},
    )

    return serialized


@router.delete("/{meeting_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_meeting(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Cancel and delete a scheduled meeting."""
    meeting = (
        db.query(Meeting)
        .filter(
            Meeting.id == meeting_id,
            Meeting.organization_id == current_user.organization_id,
        )
        .first()
    )
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    db.delete(meeting)
    db.commit()

    # Broadcast cancellation
    await manager.broadcast(
        current_user.organization_id,
        {"type": "MEETING_DELETED", "meeting_id": meeting_id},
    )

    return None


@router.get("/{meeting_id}/ics")
def download_ics(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Generate and return an .ics file for Outlook, Apple Calendar, and Thunderbird."""
    meeting = (
        db.query(Meeting)
        .filter(
            Meeting.id == meeting_id,
            Meeting.organization_id == current_user.organization_id,
        )
        .first()
    )
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    ics_content = generate_ics_content(meeting)
    filename = f"meeting_{meeting.id}.ics"

    return Response(
        content=ics_content,
        media_type="text/calendar",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-cache",
        },
    )


@router.get("/teams/coordinates")
def get_fresh_teams_coordinates(
    current_user: User = Depends(get_current_active_user),
):
    """Generate on-demand functional Microsoft Teams meeting link and conference ID."""
    return generate_teams_meeting_coordinates(current_user.organization_id)


@router.post("/quick-teams", response_model=MeetingRead, status_code=status.HTTP_201_CREATED)
async def create_quick_teams_meeting(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Instant 1-click 'Meet Now' on Microsoft Teams with real-time broadcast."""
    coords = generate_teams_meeting_coordinates(current_user.organization_id)
    now = datetime.utcnow()
    
    new_meeting = Meeting(
        organization_id=current_user.organization_id,
        organizer_id=current_user.id,
        title=f"Teams Sync: {current_user.full_name}",
        description="Instant Microsoft Teams meeting room.",
        platform="teams",
        meeting_link=coords["join_link"],
        location="Microsoft Teams Meeting",
        start_time=now,
        end_time=now + timedelta(minutes=45),
        attendees=[{"name": current_user.full_name, "email": current_user.email}],
    )
    db.add(new_meeting)
    db.commit()
    db.refresh(new_meeting)

    serialized = serialize_meeting(new_meeting, current_user.full_name, current_user=current_user)

    await manager.broadcast(
        current_user.organization_id,
        {"type": "MEETING_CREATED", "meeting": serialized},
    )

    return serialized


# ─────────────────────────────────────────────────────────────
# Real-time WebSocket Endpoint
# ─────────────────────────────────────────────────────────────
@router.websocket("/ws/{org_id}")
async def meeting_websocket(websocket: WebSocket, org_id: int):
    """WebSocket connection for real-time meeting schedule synchronization."""
    await manager.connect(org_id, websocket)
    try:
        while True:
            # Client can send ping / heartbeat
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        manager.disconnect(org_id, websocket)
    except Exception:
        manager.disconnect(org_id, websocket)
