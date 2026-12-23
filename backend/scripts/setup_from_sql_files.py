import os
import sys
from sqlalchemy import create_engine, text
from dotenv import load_dotenv

backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
root_dir = os.path.dirname(backend_dir)
sys.path.append(backend_dir)

load_dotenv(os.path.join(backend_dir, ".env"))
DATABASE_URL = os.getenv("DATABASE_URL")

def parse_branch_sql(file_path):
    """Parse employee id to branch mapping from branch.sql"""
    emp_branches = {}
    if not os.path.exists(file_path):
        print(f"Warning: {file_path} not found")
        return emp_branches
    with open(file_path, "r", encoding="utf-8") as f:
        in_copy = False
        for line in f:
            if line.startswith("COPY public.employees"):
                in_copy = True
                continue
            if in_copy:
                if line.strip() == r"\.":
                    break
                parts = line.strip().split("\t")
                emp_id = int(parts[0])
                branch = parts[-1]
                if branch and branch != r"\N":
                    emp_branches[emp_id] = branch
    return emp_branches

def parse_is_external_sql(file_path, is_user=False):
    """Parse is_external from users.sql or employee.sql"""
    data = {}
    if not os.path.exists(file_path):
        print(f"Warning: {file_path} not found")
        return data
    with open(file_path, "r", encoding="utf-8") as f:
        in_copy = False
        for line in f:
            if line.startswith("COPY public.users") or line.startswith("COPY public.employees"):
                in_copy = True
                continue
            if in_copy:
                if line.strip() == r"\.":
                    break
                parts = line.strip().split("\t")
                record_id = int(parts[0])
                # For users.sql: id, email, hashed_password, full_name, role, is_active, org_id, created_at, last_login, preferences, is_external
                # For employee.sql: ... full_name, is_external, branch
                if is_user:
                    val = parts[10] if len(parts) > 10 else "f"
                else:
                    val = parts[21] if len(parts) > 21 else "f"
                data[record_id] = (val == "t")
    return data

def run_setup():
    print(f"Connecting to database...")
    engine = create_engine(DATABASE_URL)

    with engine.begin() as conn:
        # 1. Alter users table
        print("1. Updating 'users' table schema...")
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS is_external BOOLEAN DEFAULT FALSE;"))
        conn.execute(text("UPDATE users SET is_external = FALSE WHERE is_external IS NULL;"))

        # 2. Alter employees table
        print("2. Updating 'employees' table schema...")
        conn.execute(text("ALTER TABLE employees ADD COLUMN IF NOT EXISTS is_external BOOLEAN DEFAULT FALSE;"))
        conn.execute(text("ALTER TABLE employees ADD COLUMN IF NOT EXISTS branch VARCHAR(255);"))
        conn.execute(text("UPDATE employees SET is_external = FALSE WHERE is_external IS NULL;"))

        # 3. Alter tasks table for task_type
        print("3. Updating 'tasks' table schema...")
        # Check if tasktype enum exists
        enum_check = conn.execute(text("SELECT 1 FROM pg_type WHERE typname = 'tasktype'")).scalar()
        if enum_check:
            conn.execute(text("ALTER TABLE tasks ADD COLUMN IF NOT EXISTS task_type public.tasktype;"))
        else:
            conn.execute(text("ALTER TABLE tasks ADD COLUMN IF NOT EXISTS task_type VARCHAR(11);"))

        # 4. Sync branch data from branch.sql
        branch_file = os.path.join(root_dir, "branch.sql")
        emp_branches = parse_branch_sql(branch_file)
        print(f"Found {len(emp_branches)} branch mappings in branch.sql.")
        for emp_id, branch in emp_branches.items():
            conn.execute(
                text("UPDATE employees SET branch = :branch WHERE id = :emp_id"),
                {"branch": branch, "emp_id": emp_id}
            )

        # Fallback default for any remaining NULL branches
        conn.execute(text("UPDATE employees SET branch = 'Rasipuram' WHERE branch IS NULL;"))

        # 5. Reset sequence counters
        conn.execute(text("SELECT setval('users_id_seq', COALESCE((SELECT MAX(id) FROM users), 1));"))
        conn.execute(text("SELECT setval('employees_id_seq', COALESCE((SELECT MAX(id) FROM employees), 1));"))

    print("Setup completed successfully!")

if __name__ == "__main__":
    run_setup()
