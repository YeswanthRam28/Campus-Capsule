from database import get_connection, incident_db

def clear_now():
    # 1. Clear in-memory
    incident_db.clear()
    print("In-memory database cleared.")
    
    # 2. Clear NeonDB
    conn = get_connection()
    if conn:
        try:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM incidents")
                conn.commit()
                print("NeonDB incidents table cleared.")
        except Exception as e:
            print(f"Failed to clear NeonDB: {e}")
        finally:
            conn.close()

if __name__ == "__main__":
    clear_now()
