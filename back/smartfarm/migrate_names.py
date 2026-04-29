import psycopg
import sys

db_url = "postgresql://smartfarm_user:123456@127.0.0.1:5432/smartfarm_db"

try:
    with psycopg.connect(db_url) as conn:
        with conn.cursor() as cur:
            # 1. Add new columns
            cur.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS first_name VARCHAR(150)")
            cur.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS last_name VARCHAR(150)")
            
            # 2. Check if full_name still exists to migrate data
            cur.execute("SELECT column_name FROM information_schema.columns WHERE table_name='users' AND column_name='full_name'")
            if cur.fetchone():
                print("Migrating data from full_name to first_name and last_name...")
                # Simple split: first word as first_name, the rest as last_name
                cur.execute("""
                    UPDATE users 
                    SET first_name = split_part(full_name, ' ', 1),
                        last_name = CASE 
                            WHEN strpos(full_name, ' ') > 0 THEN substr(full_name, strpos(full_name, ' ') + 1)
                            ELSE ''
                        END
                    WHERE first_name IS NULL OR first_name = ''
                """)
                # 3. Remove old column
                cur.execute("ALTER TABLE users DROP COLUMN full_name")
                print("Data migrated and full_name column dropped.")
            else:
                print("Column 'full_name' already removed or migrated.")
                
            conn.commit()
            print("PostgreSQL schema updated successfully.")
except Exception as e:
    print(f"Error: {e}")
    sys.exit(1)
