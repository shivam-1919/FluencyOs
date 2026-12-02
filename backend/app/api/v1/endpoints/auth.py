from collections import defaultdict, deque
import time

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import AuthTokenResponse, LoginRequest, RegisterRequest, UserSummary
from app.services.auth_service import authenticate_user, register_user

router = APIRouter()

_AUTH_WINDOW_SECONDS = 60.0
_AUTH_MAX_ATTEMPTS = 25
_auth_attempts: dict[str, deque[float]] = defaultdict(deque)


def _enforce_auth_rate_limit(request: Request) -> None:
    """Protect login/register against brute-force bursts using a per-IP 60s window."""
    forwarded = request.headers.get("x-forwarded-for", "")
    client_ip = (
        forwarded.split(",")[0].strip()
        if forwarded
        else (request.client.host if request.client else "unknown")
    )
    now = time.monotonic()
    bucket = _auth_attempts[client_ip]
    while bucket and (now - bucket[0]) > _AUTH_WINDOW_SECONDS:
        bucket.popleft()
    if len(bucket) >= _AUTH_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many authentication attempts. Please wait a minute before retrying.",
        )
    bucket.append(now)


@router.post("/register", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> AuthTokenResponse:
    """Create a new learner account with persisted profile and starter study plan."""
    _enforce_auth_rate_limit(request)
    try:
        return register_user(db, payload)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc


@router.post("/login", response_model=AuthTokenResponse)
def login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> AuthTokenResponse:
    """Sign in with email and password and receive a JWT access token."""
    _enforce_auth_rate_limit(request)
    try:
        return authenticate_user(db, payload)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc


@router.get("/me", response_model=UserSummary)
def get_me(current_user: User = Depends(get_current_user)) -> UserSummary:
    """Return the currently authenticated learner summary."""
    return UserSummary(
        id=current_user.id,
        email=current_user.email,
        full_name=current_user.full_name,
        is_active=current_user.is_active,
        created_at=current_user.created_at,
    )
