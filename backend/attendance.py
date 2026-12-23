import os
import psutil
import subprocess
import asyncio
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends, HTTPException, Request, Query
from pydantic import BaseModel
from typing import Optional
from config import db
from app.core.deps import get_current_user as _get_current_user

# Indian Standard Time (IST, UTC+5:30) expressions for PostgreSQL
# Ensures accurate clock-in/out and date tracking regardless of whether VM or Postgres runs in UTC
IST_TIME_SQL = "(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::time"
IST_DATE_SQL = "(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date"

def get_current_user(user = Depends(_get_current_user)):
    role_str = user.role.value if hasattr(user.role, 'value') else str(user.role)
    # Map backend lowercase roles to capitalized roles expected by attendance script
    role_map = {
        'employee': 'Employee',
        'intern': 'Employee',
        'manager': 'Manager',
        'team_lead': 'Manager',
        'admin': 'Admin',
        'super_admin': 'Admin',
        'hr': 'Admin'
    }
    capitalized_role = role_map.get(role_str, 'Employee')
    return {
        "id": user.id,
        "role": capitalized_role,
        "email": user.email,
        "raw_role": role_str,
        "full_name": getattr(user, "full_name", "")
    }

router = APIRouter()

OFFICE_WIFI_IP = os.getenv("OFFICE_WIFI_IP", "103.225.126.228")
OFFICE_WIFI_IP_PREFIX = os.getenv("OFFICE_WIFI_IP_PREFIX", "103.225.126.")
OFFICE_WIFI_SSID = os.getenv("OFFICE_WIFI_SSID", "Placement Block")

class ToggleAttendanceRequest(BaseModel):
    workMode: Optional[str] = "Work From Office"

def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    client_host = request.client.host if request.client else ""
    return client_host.replace("::ffff:", "")

def check_is_office_network(request: Request) -> bool:
    client_ip = get_client_ip(request)
    is_loopback = not client_ip or client_ip in ["127.0.0.1", "::1", "localhost"]

    if is_loopback:
        if os.name == "nt":
            try:
                output = subprocess.check_output(
                    'powershell -Command "(Get-NetConnectionProfile).Name"',
                    text=True,
                    timeout=1.5
                ).strip()
                if OFFICE_WIFI_SSID.lower() in output.lower():
                    return True
            except Exception:
                pass

        try:
            for interface, addrs in psutil.net_if_addrs().items():
                for addr in addrs:
                    if addr.family.name == "AF_INET":
                        ip_addr = addr.address
                        if ip_addr == OFFICE_WIFI_IP or ip_addr.startswith(OFFICE_WIFI_IP_PREFIX):
                            return True
        except Exception:
            pass

        return False

    # Support both office public IP (when deployed) and internal LAN IP (when local)
    return (
        client_ip == OFFICE_WIFI_IP
        or client_ip.startswith(OFFICE_WIFI_IP_PREFIX)
        or client_ip.startswith("172.21.39.")
        or client_ip.startswith("103.225.126.")
    )

@router.get("")
async def get_attendance(
    request: Request,
    scope: str = 'all',  # 'all' (Admin/Manager) or 'my' (Personal)
    search: str = '',
    employeeId: str = '',
    departmentId: str = '',
    workMode: str = '',
    date: str = '',
    from_date: str = Query('', alias='from'),
    to_date: str = Query('', alias='to'),
    page: str = '1',
    pageSize: str = '20',
    roleFilter: str = '',
    statusFilter: str = '',
    current_user: dict = Depends(get_current_user)
):
    try:
        role = current_user["role"]
        user_id = current_user["id"]
        user_email = current_user.get("email", "")

        # Non-manager/admin roles are strictly restricted to their own attendance records
        if role == "Employee":
            scope = "my"

        where_clause = "WHERE 1=1"
        params = []
        p_count = 1

        if scope == "my":
            where_clause += f" AND (e.user_id = ${p_count} OR LOWER(a.email) = LOWER(${p_count + 1}))"
            params.extend([user_id, user_email])
            p_count += 2
        else:
            if role == "Manager":
                where_clause += " AND (u.role IS NULL OR u.role::text NOT IN ('admin', 'super_admin'))"

            if employeeId:
                where_clause += f" AND (e.id = ${p_count} OR a.employee_id = ${p_count})"
                params.append(int(employeeId))
                p_count += 1

            if departmentId and departmentId.strip():
                try:
                    where_clause += f" AND e.department_id = ${p_count}"
                    params.append(int(departmentId.strip()))
                    p_count += 1
                except ValueError:
                    pass

            if search and search.strip():
                s_term = f"%{search.strip().lower()}%"
                where_clause += f" AND (LOWER(e.full_name) LIKE ${p_count} OR LOWER(a.email) LIKE ${p_count} OR LOWER(COALESCE(e.employee_code, '')) LIKE ${p_count} OR LOWER(COALESCE(e.designation, '')) LIKE ${p_count})"
                params.append(s_term)
                p_count += 1

            if roleFilter and roleFilter.strip():
                where_clause += f" AND u.role::text ILIKE ${p_count}"
                params.append(roleFilter.strip().lower())
                p_count += 1

        if workMode and workMode.strip():
            where_clause += f" AND a.work_mode = ${p_count}"
            params.append(workMode.strip())
            p_count += 1

        from_val = (request.query_params.get('from') or 
                    request.query_params.get('fromDate') or 
                    request.query_params.get('startDate') or 
                    (from_date if isinstance(from_date, str) else '') or '').strip() or None

        to_val = (request.query_params.get('to') or 
                  request.query_params.get('toDate') or 
                  request.query_params.get('endDate') or 
                  (to_date if isinstance(to_date, str) else '') or '').strip() or None

        is_all_dates = (request.query_params.get('allDates') == 'true' or 
                        date == 'all' or 
                        request.query_params.get('datePreset') == 'all')

        if date and date.strip() and date != 'all':
            try:
                d_obj = datetime.strptime(date.strip(), "%Y-%m-%d").date()
                where_clause += f" AND a.date = ${p_count}"
                params.append(d_obj)
                p_count += 1
            except ValueError:
                pass
        elif not from_val and not to_val and not is_all_dates and scope == "all":
            # Default for all-employee view is today's date if no date range or allDates specified
            where_clause += f" AND a.date = {IST_DATE_SQL}"

        if from_val:
            try:
                from_obj = datetime.strptime(from_val.strip(), "%Y-%m-%d").date()
                where_clause += f" AND a.date >= ${p_count}"
                params.append(from_obj)
                p_count += 1
            except ValueError:
                pass

        if to_val:
            try:
                to_obj = datetime.strptime(to_val.strip(), "%Y-%m-%d").date()
                where_clause += f" AND a.date <= ${p_count}"
                params.append(to_obj)
                p_count += 1
            except ValueError:
                pass

        record_where_clause = where_clause
        record_params = list(params)
        record_p_count = p_count

        if statusFilter == "Present":
            record_where_clause += " AND a.status IN ('Present', 'Late')"
        elif statusFilter == "Late":
            record_where_clause += " AND a.status = 'Late'"
        elif statusFilter == "Absent":
            record_where_clause += " AND a.status = 'Absent'"
        elif statusFilter == "Active":
            record_where_clause += " AND a.clock_in IS NOT NULL AND a.clock_out IS NULL"
        elif statusFilter == "CheckedOut":
            record_where_clause += " AND a.clock_out IS NOT NULL"

        # Global Today Stats for Admin/Manager
        overview_stats = {
            "totalEmployees": 0,
            "todayPresent": 0,
            "todayLate": 0,
            "todayCheckedOut": 0,
            "todayActiveNow": 0,
            "todayAbsent": 0,
            "todayWFH": 0,
            "todayOffice": 0
        }

        # Fetch departments list
        depts_rows = await db.query("SELECT id, name FROM departments ORDER BY name ASC")
        departments_list = [{"id": r["id"], "name": r["name"]} for r in depts_rows]

        # Total active employees in scope
        emp_filter_sql = "WHERE status = 'active'"
        if role == "Manager":
            emp_filter_sql += " AND (user_id IS NULL OR user_id NOT IN (SELECT id FROM users WHERE role::text IN ('admin', 'super_admin')))"
        tot_emp_row = await db.query_row(f"SELECT COUNT(*) FROM employees {emp_filter_sql}")
        total_emp_count = int(tot_emp_row["count"] or 0) if tot_emp_row else 0

        # Stats for today across organization
        today_stats_row = await db.query_row(f"""
            SELECT
                COUNT(*) FILTER (WHERE a.status IN ('Present', 'Late')) as present_count,
                COUNT(*) FILTER (WHERE a.status = 'Late') as late_count,
                COUNT(*) FILTER (WHERE a.clock_out IS NOT NULL) as checked_out_count,
                COUNT(*) FILTER (WHERE a.clock_in IS NOT NULL AND a.clock_out IS NULL) as active_now_count,
                COUNT(*) FILTER (WHERE a.work_mode = 'Work From Home' AND a.clock_in IS NOT NULL) as wfh_count,
                COUNT(*) FILTER (WHERE a.work_mode = 'Work From Office' AND a.clock_in IS NOT NULL) as office_count
            FROM attendance a
            LEFT JOIN employees e ON (a.email = e.email OR a.employee_id = e.id)
            LEFT JOIN users u ON e.user_id = u.id
            WHERE a.date = {IST_DATE_SQL}
        """)

        if today_stats_row:
            pres = int(today_stats_row["present_count"] or 0)
            overview_stats = {
                "totalEmployees": total_emp_count,
                "todayPresent": pres,
                "todayLate": int(today_stats_row["late_count"] or 0),
                "todayCheckedOut": int(today_stats_row["checked_out_count"] or 0),
                "todayActiveNow": int(today_stats_row["active_now_count"] or 0),
                "todayAbsent": max(0, total_emp_count - pres),
                "todayWFH": int(today_stats_row["wfh_count"] or 0),
                "todayOffice": int(today_stats_row["office_count"] or 0)
            }

        # Current user today attendance & monthly stats
        emp_for_user = await db.query_row(
            "SELECT id, email, full_name FROM employees WHERE user_id = $1 OR LOWER(email) = LOWER($2) LIMIT 1",
            user_id, user_email
        )
        emp_db_id = emp_for_user["id"] if emp_for_user else None
        emp_db_email = emp_for_user["email"] if emp_for_user else user_email

        today_att = None
        today_row = await db.query_row(
            f"""SELECT a.*, e.full_name as "employeeName", e.email as "employeeEmail"
               FROM attendance a
               LEFT JOIN employees e ON (a.employee_id = e.id OR LOWER(a.email) = LOWER(e.email))
               WHERE (a.employee_id = $1 OR LOWER(a.email) = LOWER($2))
                 AND a.date = {IST_DATE_SQL}
               ORDER BY a.id DESC
               LIMIT 1""",
            emp_db_id, emp_db_email
        )
        if today_row:
            today_att = {
                "id": today_row["id"],
                "email": today_row["email"],
                "date": str(today_row["date"]),
                "clockIn": str(today_row["clock_in"]) if today_row["clock_in"] else None,
                "clockOut": str(today_row["clock_out"]) if today_row["clock_out"] else None,
                "status": today_row["status"],
                "workMode": today_row.get("work_mode") or "Work From Office",
                "employeeName": today_row["employeeName"],
                "employeeEmail": today_row["employeeEmail"] or today_row["email"],
            }

        ms_row = await db.query_row(
            f"""SELECT
                COUNT(*) FILTER (WHERE a.status IN ('Present', 'Late')) as present_count,
                COUNT(*) FILTER (WHERE a.status = 'Late') as late_count,
                COUNT(*) FILTER (WHERE a.status = 'Absent') as absent_count
              FROM attendance a
              WHERE (a.employee_id = $1 OR LOWER(a.email) = LOWER($2))
                AND a.date >= date_trunc('month', {IST_DATE_SQL})
                AND a.date <= {IST_DATE_SQL}""",
            emp_db_id, emp_db_email
        )
        monthly_stats = {
            "presentCount": int(ms_row["present_count"] or 0) if ms_row else 0,
            "lateCount": int(ms_row["late_count"] or 0) if ms_row else 0,
            "absentCount": int(ms_row["absent_count"] or 0) if ms_row else 0,
        }

        # Filtered counts & records
        count_sql = f"""
            SELECT COUNT(*) FROM attendance a
            LEFT JOIN employees e ON (a.email = e.email OR a.employee_id = e.id)
            LEFT JOIN users u ON e.user_id = u.id
            LEFT JOIN departments d ON e.department_id = d.id
            {record_where_clause}
        """
        count_row = await db.query_row(count_sql, *record_params)
        total = int(count_row["count"] or 0) if count_row else 0

        page_num = max(1, int(page) if page.isdigit() else 1)
        size = max(1, int(pageSize) if pageSize.isdigit() else 20)
        offset = (page_num - 1) * size

        records_sql = f"""
            SELECT 
                a.id,
                a.employee_id as "employeeId",
                a.email,
                a.date,
                a.clock_in as "clockIn",
                a.clock_out as "clockOut",
                a.status,
                a.work_mode as "workMode",
                COALESCE(e.full_name, a.email) as "employeeName",
                e.email as "employeeEmail",
                e.employee_code as "employeeCode",
                e.avatar_url as "avatarUrl",
                e.designation as "designationTitle",
                d.name as "departmentName",
                d.id as "departmentId",
                u.role as "userRole"
            FROM attendance a
            LEFT JOIN employees e ON (a.email = e.email OR a.employee_id = e.id)
            LEFT JOIN users u ON e.user_id = u.id
            LEFT JOIN departments d ON e.department_id = d.id
            {record_where_clause}
            ORDER BY
                a.date DESC,
                COALESCE(e.full_name, a.email) ASC,
                a.clock_in DESC NULLS LAST
            LIMIT ${record_p_count} OFFSET ${record_p_count + 1}
        """
        rec_rows = await db.query(records_sql, *record_params, size, offset)

        records = [
            {
                "id": r["id"],
                "employeeId": r["employeeId"],
                "email": r["email"],
                "date": str(r["date"]),
                "clockIn": str(r["clockIn"]) if r["clockIn"] else None,
                "clockOut": str(r["clockOut"]) if r["clockOut"] else None,
                "status": r["status"],
                "workMode": (r.get("workMode") or "Work From Office") if r["status"] in ["Present", "Late"] else None,
                "employeeName": r["employeeName"] or r["email"],
                "employeeEmail": r["employeeEmail"] or r["email"],
                "employeeCode": r["employeeCode"] or "",
                "avatarUrl": r["avatarUrl"] or "",
                "designationTitle": r["designationTitle"] or "",
                "departmentName": r["departmentName"] or "",
                "departmentId": r["departmentId"],
                "userRole": r["userRole"] or "Employee"
            }
            for r in rec_rows
        ]

        is_office_net = check_is_office_network(request)

        return {
            "success": True,
            "data": {
                "records": records,
                "total": total,
                "page": page_num,
                "pageSize": size,
                "totalPages": max(1, (total + size - 1) // size),
                "isOfficeNetwork": is_office_net,
                "todayAttendance": today_att,
                "monthlyStats": monthly_stats,
                "overviewStats": overview_stats,
                "departments": departments_list,
                "canViewAll": role in ["Admin", "Manager"]
            }
        }
    except Exception as e:
        print("Attendance GET error:", e)
        raise HTTPException(status_code=500, detail={"success": False, "message": f"Database error: {str(e)}"})

@router.post("/toggle")
async def toggle_attendance(
    request: Request,
    req: ToggleAttendanceRequest,
    current_user: dict = Depends(get_current_user)
):
    try:
        user_id = current_user["id"]
        role = current_user["role"]

        if role not in ["Employee", "Manager", "Admin"]:
            raise HTTPException(status_code=403, detail={"success": False, "message": f"You are not authorized to check in/out. Role: {role}"})

        emp_row = await db.query_row(
            "SELECT id, email, full_name FROM employees WHERE user_id = $1 OR LOWER(email) = LOWER($2) LIMIT 1",
            user_id, current_user.get("email", "")
        )
        if not emp_row:
            raise HTTPException(status_code=400, detail={"success": False, "message": "Employee profile not found"})

        today_att = await db.query_row(
            f"""SELECT * FROM attendance
               WHERE (employee_id = $1 OR LOWER(email) = LOWER($2)) AND date = {IST_DATE_SQL}
               ORDER BY id DESC LIMIT 1""",
            emp_row["id"], emp_row["email"]
        )

        if today_att and today_att["clock_in"] and not today_att["clock_out"]:
            updated = await db.query_row(
                f"""UPDATE attendance
                   SET clock_out = {IST_TIME_SQL}
                   WHERE id = $1
                   RETURNING *""",
                today_att["id"]
            )
            r = dict(updated)
            return {
                "success": True,
                "data": {
                    "action": "checked-out",
                    "attendance": {
                        "id": r["id"],
                        "email": r["email"],
                        "date": str(r["date"]),
                        "clockIn": str(r["clock_in"]) if r["clock_in"] else None,
                        "clockOut": str(r["clock_out"]) if r["clock_out"] else None,
                        "status": r["status"],
                        "workMode": r.get("work_mode") or "Work From Office",
                        "employeeName": emp_row["full_name"],
                        "employeeEmail": emp_row["email"],
                    }
                }
            }

        work_mode = "Work From Home" if req.workMode == "Work From Home" else "Work From Office"
        is_office_ip = check_is_office_network(request)

        if work_mode == "Work From Office":
            if not is_office_ip:
                raise HTTPException(status_code=403, detail={
                    "success": False,
                    "message": "Work From Office login is allowed only when connected to Company Wi-Fi (Placement Block)."
                })
        else:
            if is_office_ip:
                raise HTTPException(status_code=403, detail={
                    "success": False,
                    "message": "Work From Home is not allowed when connected to Company Wi-Fi."
                })

        late_row = await db.query_row(f"SELECT {IST_TIME_SQL} > '09:30:00' AS is_late")
        clock_status = "Late" if late_row["is_late"] else "Present"

        if today_att and today_att["clock_in"] and today_att["clock_out"]:
            # Resuming work / re-clock in
            # Also ensure clock_in is set to IST if it was missing
            updated = await db.query_row(
                """UPDATE attendance
                   SET clock_out = NULL, work_mode = $2
                   WHERE id = $1
                   RETURNING *""",
                today_att["id"], work_mode
            )
            r = dict(updated)
            return {
                "success": True,
                "data": {
                    "action": "checked-in",
                    "attendance": {
                        "id": r["id"],
                        "email": r["email"],
                        "date": str(r["date"]),
                        "clockIn": str(r["clock_in"]) if r["clock_in"] else None,
                        "clockOut": None,
                        "status": r["status"],
                        "workMode": r.get("work_mode") or "Work From Office",
                        "employeeName": emp_row["full_name"],
                        "employeeEmail": emp_row["email"],
                    }
                }
            }

        if not today_att:
            inserted = await db.query_row(
                f"""INSERT INTO attendance (employee_id, email, date, clock_in, clock_out, status, work_mode)
                   VALUES ($1, $2, {IST_DATE_SQL}, {IST_TIME_SQL}, NULL, $3, $4)
                   RETURNING *""",
                emp_row["id"], emp_row["email"], clock_status, work_mode
            )
            r = dict(inserted)
            return {
                "success": True,
                "data": {
                    "action": "checked-in",
                    "attendance": {
                        "id": r["id"],
                        "email": r["email"],
                        "date": str(r["date"]),
                        "clockIn": str(r["clock_in"]) if r["clock_in"] else None,
                        "clockOut": str(r["clock_out"]) if r["clock_out"] else None,
                        "status": r["status"],
                        "workMode": r.get("work_mode") or "Work From Office",
                        "employeeName": emp_row["full_name"],
                        "employeeEmail": emp_row["email"],
                    }
                }
            }

        updated = await db.query_row(
            f"""UPDATE attendance
               SET clock_in = {IST_TIME_SQL}, status = $2, work_mode = $3, employee_id = $4
               WHERE id = $1
               RETURNING *""",
            today_att["id"], clock_status, work_mode, emp_row["id"]
        )
        r = dict(updated)
        return {
            "success": True,
            "data": {
                "action": "checked-in",
                "attendance": {
                    "id": r["id"],
                    "email": r["email"],
                    "date": str(r["date"]),
                    "clockIn": str(r["clock_in"]) if r["clock_in"] else None,
                    "clockOut": str(r["clock_out"]) if r["clock_out"] else None,
                    "status": r["status"],
                    "workMode": r.get("work_mode") or "Work From Office",
                    "employeeName": emp_row["full_name"],
                    "employeeEmail": emp_row["email"],
                }
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail={"success": False, "message": f"Database error: {str(e)}"})


def update_env_file(key: str, value: str):
    env_paths = [".env", "backend/.env", os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")]
    target_path = ".env"
    for p in env_paths:
        if os.path.exists(p):
            target_path = p
            break
    lines = []
    if os.path.exists(target_path):
        with open(target_path, "r", encoding="utf-8") as f:
            lines = f.readlines()
    found = False
    new_lines = []
    for line in lines:
        if line.strip().startswith(f"{key}="):
            new_lines.append(f"{key}={value}\n")
            found = True
        else:
            new_lines.append(line)
    if not found:
        new_lines.append(f"{key}={value}\n")
    with open(target_path, "w", encoding="utf-8") as f:
        f.writelines(new_lines)


class WifiConfigRequest(BaseModel):
    wifi_ip: str
    wifi_ip_prefix: Optional[str] = None
    wifi_ssid: Optional[str] = None


@router.get("/wifi-config")
async def get_wifi_config(request: Request, current_user = Depends(get_current_user)):
    raw_role = (current_user.get("raw_role") or "").lower()
    if raw_role not in ["admin", "super_admin", "hr", "manager"]:
        raise HTTPException(status_code=403, detail="Permission denied: Admin or HR only.")
    detected_ip = get_client_ip(request)
    return {
        "wifi_ip": OFFICE_WIFI_IP,
        "wifi_ip_prefix": OFFICE_WIFI_IP_PREFIX,
        "wifi_ssid": OFFICE_WIFI_SSID,
        "detected_client_ip": detected_ip
    }


@router.post("/wifi-config")
async def update_wifi_config(payload: WifiConfigRequest, current_user = Depends(get_current_user)):
    global OFFICE_WIFI_IP, OFFICE_WIFI_IP_PREFIX, OFFICE_WIFI_SSID
    raw_role = (current_user.get("raw_role") or "").lower()
    if raw_role not in ["admin", "super_admin", "hr", "manager"]:
        raise HTTPException(status_code=403, detail="Permission denied: Admin or HR only.")

    clean_ip = payload.wifi_ip.strip()
    if not clean_ip:
        raise HTTPException(status_code=400, detail="Office Wi-Fi IP is required.")

    OFFICE_WIFI_IP = clean_ip
    if payload.wifi_ip_prefix is not None and payload.wifi_ip_prefix.strip():
        OFFICE_WIFI_IP_PREFIX = payload.wifi_ip_prefix.strip()
    else:
        parts = clean_ip.split(".")
        if len(parts) == 4:
            OFFICE_WIFI_IP_PREFIX = ".".join(parts[:3]) + "."
        else:
            OFFICE_WIFI_IP_PREFIX = clean_ip

    if payload.wifi_ssid is not None:
        OFFICE_WIFI_SSID = payload.wifi_ssid.strip()

    try:
        update_env_file("OFFICE_WIFI_IP", OFFICE_WIFI_IP)
        update_env_file("OFFICE_WIFI_IP_PREFIX", OFFICE_WIFI_IP_PREFIX)
        update_env_file("OFFICE_WIFI_SSID", OFFICE_WIFI_SSID)
    except Exception as e:
        print(f"Warning: Failed to update .env: {e}")

    return {
        "status": "success",
        "message": "Office Wi-Fi settings updated successfully.",
        "wifi_ip": OFFICE_WIFI_IP,
        "wifi_ip_prefix": OFFICE_WIFI_IP_PREFIX,
        "wifi_ssid": OFFICE_WIFI_SSID
    }


async def mark_daily_absentees(target_date_str: str = None):
    try:
        date_sql = "$1::date" if target_date_str else IST_DATE_SQL
        params = [target_date_str] if target_date_str else []

        print(f"⏰ Running Daily Absence Auto-Job for date: {target_date_str or 'today'}")

        query = f"""
            SELECT e.id, e.email, e.full_name
            FROM employees e
            LEFT JOIN users u ON e.user_id = u.id
            WHERE e.status = 'active'
              AND COALESCE(u.role, '') != 'Admin'
              AND e.email NOT IN (
                SELECT email FROM attendance WHERE date = {date_sql}
              )
        """
        absentees = await db.query(query, *params)

        if not absentees:
            print("   ✓ All active employees have attendance records for today.")
            return {"insertedCount": 0, "absentees": []}

        inserted_count = 0
        for emp in absentees:
            insert_sql = f"""
                INSERT INTO attendance (employee_id, email, date, clock_in, clock_out, status, work_mode)
                VALUES ($1, $2, {date_sql}, NULL, NULL, 'Absent', 'Work From Office')
                ON CONFLICT (employee_id, date) DO NOTHING
            """
            await db.execute(insert_sql, emp["id"], emp["email"], *params)
            inserted_count += 1

        print(f"   ✅ Successfully created 'Absent' records for {inserted_count} employee(s).")
        return {"insertedCount": inserted_count, "absentees": [a["email"] for a in absentees]}
    except Exception as err:
        print("❌ Daily Absence Auto-Job failed:", err)
        raise err

if __name__ == "__main__":
    asyncio.run(mark_daily_absentees())
