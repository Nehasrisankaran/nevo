import os
import openpyxl
from datetime import datetime
from app.db.session import SessionLocal
from app.models.models import (
    User, Employee, UserRole, EmploymentStatus, AccessPolicy, AccessTargetType
)

DEFAULT_HASH = "$2b$12$Pz7bvOg.GYGTNVxd4XOqNuvc6I.4Y8WWiDRfKCrcepIHUXdDJSnkO"
ORG_ID = 1

# List of users that already had active tasks/work and MUST remain with standard access
PRESERVED_NAMES = {
    "MANIKANDAN S", "MANIKANDAN SUBRAMANIAN",
    "DEEPA LAKSHMI V", "DEEPALAKSHMI.V",
    "MUKILARASI G", "G. MUKILARASI",
    "B ANANTH"
}

ATTENDANCE_ONLY_RULES = {
    "attendance": ["view", "edit"],
    "dashboard": ["view"],
    "my_work": ["DENY"],
    "projects": ["DENY"],
    "team": ["DENY"],
    "departments": ["DENY"],
    "employees": ["DENY"],
    "calendar": ["DENY"],
    "project_manager": ["DENY"],
    "bugs": ["DENY"]
}

def clean_str(val):
    if val is None:
        return None
    s = str(val).strip()
    return s if s and s != "None" else None

def run_import():
    db = SessionLocal()
    try:
        # Load Existing Users & Employees
        existing_users = db.query(User).all()
        existing_emails = {u.email.lower().strip(): u for u in existing_users if u.email}
        existing_names = {u.full_name.lower().strip(): u for u in existing_users if u.full_name}
        existing_codes = {e.employee_code.lower().strip(): e for e in db.query(Employee).all() if e.employee_code}

        excel_path = os.path.join(os.path.dirname(__file__), "..", "docs", "Emply_details.xlsx")
        att_path = os.path.join(os.path.dirname(__file__), "..", "docs", "Attenance Details.xlsx")

        # Designation map from Work From Home sheet
        wfh_desigs = {}
        if os.path.exists(att_path):
            wb_att = openpyxl.load_workbook(att_path, data_only=True)
            if "Work From Home" in wb_att.sheetnames:
                ws_wfh = wb_att["Work From Home"]
                for r in range(4, ws_wfh.max_row + 1):
                    n = ws_wfh.cell(row=r, column=2).value
                    d = ws_wfh.cell(row=r, column=3).value
                    if n:
                        wfh_desigs[str(n).strip().upper()] = clean_str(d)

        wb = openpyxl.load_workbook(excel_path, data_only=True)
        candidates = {}

        # Parse sheets: 'Revised' first, then 'Sheet1'
        for sheetname in ["Revised", "Sheet1"]:
            if sheetname not in wb.sheetnames:
                continue
            ws = wb[sheetname]
            for r in range(2, ws.max_row + 1):
                vals = [ws.cell(row=r, column=c).value for c in range(1, 12)]
                code = clean_str(vals[0])
                name = clean_str(vals[1])
                if not name:
                    continue
                proj = clean_str(vals[2])
                doj = clean_str(vals[3])
                if doj and len(doj) >= 10:
                    doj = doj[:10]
                dob = clean_str(vals[4])
                if dob and len(dob) >= 10:
                    dob = dob[:10]
                blood = clean_str(vals[5])
                phone = clean_str(vals[6])
                email = clean_str(vals[7])
                personal_email = clean_str(vals[8])
                emergency = clean_str(vals[9])
                address = clean_str(vals[10])

                key = name.upper()
                if key not in candidates or (not candidates[key]["email"] and email):
                    candidates[key] = {
                        "code": code,
                        "name": name,
                        "project": proj,
                        "doj": doj,
                        "dob": dob,
                        "blood": blood,
                        "phone": phone,
                        "email": email.lower() if email else None,
                        "personal_email": personal_email.lower() if personal_email else None,
                        "emergency": emergency,
                        "address": address
                    }

        print(f"Loaded {len(candidates)} unique candidates from Excel.")

        added_count = 0
        skipped_count = 0

        for key, rec in candidates.items():
            name = rec["name"]
            code = rec["code"]
            email = rec["email"]
            name_clean = name.lower()

            # Generate email if missing
            if not email:
                first_part = "".join(ch for ch in name.lower().split()[0] if ch.isalnum())
                email = f"{first_part}.ext@viyansys.com"
                print(f"Generated email for {name}: {email}")

            # Check if user already exists
            if email in existing_emails or (code and code.lower() in existing_codes):
                print(f"Skipping already existing record: {name} ({code or 'No Code'}, {email})")
                skipped_count += 1
                continue

            # Check similarity with existing internal names
            is_internal_sim = False
            for ex_n in existing_names:
                if (len(name_clean) > 4 and name_clean in ex_n) or (len(ex_n) > 4 and ex_n in name_clean):
                    is_internal_sim = True
                    break
            if is_internal_sim and key not in PRESERVED_NAMES:
                print(f"Skipping matching existing employee: {name}")
                skipped_count += 1
                continue

            # Determine designation
            desig = wfh_desigs.get(name.upper()) or rec["project"] or "Associate"

            # 1. Create User
            new_user = User(
                email=email,
                hashed_password=DEFAULT_HASH,
                full_name=name,
                role=UserRole.employee,
                is_active=True,
                is_external=True,
                organization_id=ORG_ID,
                created_at=datetime.utcnow()
            )
            db.add(new_user)
            db.flush()

            # 2. Create Employee
            new_emp = Employee(
                user_id=new_user.id,
                organization_id=ORG_ID,
                department_id=None, # Leave unassigned
                employee_code=code,
                designation=desig,
                phone=rec["phone"],
                status=EmploymentStatus.active,
                date_joined=rec["doj"],
                dob=rec["dob"],
                blood_group=rec["blood"],
                personal_email=rec["personal_email"],
                emergency_contact=rec["emergency"],
                permanent_address=rec["address"],
                is_external=True,
                employee_type="External",
                created_at=datetime.utcnow()
            )
            db.add(new_emp)
            db.flush()

            # 3. Create Attendance-Only Policy User Override
            policy = AccessPolicy(
                organization_id=ORG_ID,
                target_type=AccessTargetType.user,
                target_id=str(new_user.id),
                rules=ATTENDANCE_ONLY_RULES
            )
            db.add(policy)

            existing_emails[email] = new_user
            if code:
                existing_codes[code.lower()] = new_emp
            added_count += 1
            print(f"Added External Employee: ID {new_emp.id} | User {new_user.id} | {name} | {email} | {code or 'No Code'}")

        db.commit()
        print(f"\nImport Summary: Successfully added {added_count} external employees with Attendance-Only access ({skipped_count} skipped/existing).")

    except Exception as e:
        db.rollback()
        print(f"Error during import: {e}")
        raise
    finally:
        db.close()

if __name__ == "__main__":
    run_import()
