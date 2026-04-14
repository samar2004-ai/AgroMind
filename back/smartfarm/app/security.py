from passlib.context import CryptContext
from jose import jwt
from datetime import datetime, timedelta

PWD_CONTEXT = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")

SECRET_KEY = "AgroMind_2026_Secure_Super_Secret_Key_99_STIP_Tunisia" # هذا هو المفتاح اللي اخترتولك
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_HOURS = 24 # مدة الصلاحية طويلة كما طلبتِ

def hash_password(password: str):
    # نزيدو .encode('utf-8') ونقصو أول 72 حرف باش نهنيو على الـ Bcrypt
    return PWD_CONTEXT.hash(password)

def verify_password(plain_password, hashed_password):
    # نفس الشيء هنا عند التثبت
    return PWD_CONTEXT.verify(plain_password, hashed_password)
def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(hours=ACCESS_TOKEN_EXPIRE_HOURS)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt
