import psycopg

db_url = "postgresql://smartfarm_user:123456@127.0.0.1:5432/smartfarm_db"

try:
    with psycopg.connect(db_url) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id, email, full_name, phone FROM users")
            rows = cur.fetchall()
            print(f"Nombre d'utilisateurs : {len(rows)}")
            print("-" * 60)
            print(f"{'ID':<4} | {'Email':<25} | {'Nom':<20} | {'Telephone':<15}")
            print("-" * 60)
            for r in rows:
                print(f"{r[0]:<4} | {r[1]:<25} | {r[2]:<20} | {str(r[3]):<15}")
except Exception as e:
    print(f"Erreur : {e}")
