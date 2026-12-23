import os
import sys

# add parent directory to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import create_engine, text
from app.db.session import SessionLocal
from app.models.models import Employee, User
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), '.env'))
DATABASE_URL = os.getenv('DATABASE_URL')

def update_db():
    print(f"Connecting to {DATABASE_URL}")
    engine = create_engine(DATABASE_URL)
    
    # Check if column exists, add if not
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE employees ADD COLUMN branch VARCHAR(255);"))
            conn.commit()
            print("Added 'branch' column to 'employees' table.")
        except Exception as e:
            print("Column 'branch' might already exist or another error occurred:", e)
            conn.rollback()

    # Update branches
    db = SessionLocal()
    try:
        employees = db.query(Employee).all()
        chennai_employees = [
            "Rahul Harivansh",
            "Sai Vignesh JS",
            "Jeyahari R",
            "Swathi T"
        ]
        
        for emp in employees:
            user = db.query(User).filter(User.id == emp.user_id).first()
            if user and any(c_name.lower() in user.full_name.lower() for c_name in chennai_employees):
                emp.branch = "Chennai"
            else:
                emp.branch = "Rasipuram"
        
        db.commit()
        print("Successfully updated employee branches.")
    except Exception as e:
        db.rollback()
        print("Error updating branches:", e)
    finally:
        db.close()

if __name__ == "__main__":
    update_db()
