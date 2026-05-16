"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/security.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import User

PWD_CONTEXT = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")
BEARER_SCHEME = HTTPBearer(auto_error=False)


# JURY-FUNC: Orchestre la logique metier pour: hash password.
def hash_password(password: str):
    return PWD_CONTEXT.hash(password)


# JURY-FUNC: Valide les preconditions/regles pour: verify password.
def verify_password(plain_password, hashed_password):
    return PWD_CONTEXT.verify(plain_password, hashed_password)


# JURY-FUNC: Cree une nouvelle ressource pour: create access token.
def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)
    to_encode.update(
        {
            "exp": expire,
            "iat": datetime.now(timezone.utc),
        }
    )
    return jwt.encode(to_encode, settings.secret_key, algorithm=settings.algorithm)


# JURY-FUNC: Recupere les donnees pour: get current user.
def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(BEARER_SCHEME),
    db: Session = Depends(get_db),
):
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )

    token = credentials.credentials
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )

    user_id = payload.get("user_id")
    if user_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload",
        )

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )

    return user


# JURY-FUNC: Recupere les donnees pour: get optional user.
def get_optional_user(
    credentials: HTTPAuthorizationCredentials = Depends(BEARER_SCHEME),
    db: Session = Depends(get_db),
):
    """Returns the current user if token is valid, otherwise returns None (no 401 raised)."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        return None
    try:
        payload = jwt.decode(credentials.credentials, settings.secret_key, algorithms=[settings.algorithm])
        user_id = payload.get("user_id")
        if user_id is None:
            return None
        return db.query(User).filter(User.id == user_id).first()
    except JWTError:
        return None



