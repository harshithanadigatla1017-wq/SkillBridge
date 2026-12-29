import os
from datetime import date, datetime
from typing import Dict, List

from fastapi import (
    FastAPI,
    Depends,
    HTTPException,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.encoders import jsonable_encoder
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, Field, ConfigDict
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from database import SessionLocal, create_tables
import matching
from models import (
    Student,
    Project,
    ProjectApplication,
    ProjectApplication as Application,
    Notification,
    ConnectionRequest,
    Message,
    Task,
    TaskComment
)
from security import (
    hash_password,
    verify_password,
    create_access_token,
    decode_access_token,
)


app = FastAPI(title="SkillBridge API")
create_tables()
matching.warmup_async()
bearer_scheme = HTTPBearer(auto_error=False)



# Local dev origins plus any deployed frontend URLs (comma-separated in .env,
# e.g. CORS_ORIGINS=https://skillbridge.vercel.app)
_extra_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174",
        *_extra_origins,
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)



# =========================================================
# WEBSOCKET CONNECTION MANAGER
# =========================================================

class ConnectionManager:
    """
    Keeps track of active WebSocket connections.
    One student may be connected from multiple browser tabs/devices.
    """

    def __init__(self):
        self.active_connections: Dict[int, List[WebSocket]] = {}

    async def connect(self, student_id: int, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.setdefault(student_id, []).append(websocket)

    def disconnect(self, student_id: int, websocket: WebSocket):
        connections = self.active_connections.get(student_id, [])

        if websocket in connections:
            connections.remove(websocket)

        if not connections and student_id in self.active_connections:
            del self.active_connections[student_id]

    async def send_to_student(self, student_id: int, event: dict):
        connections = list(self.active_connections.get(student_id, []))

        for websocket in connections:
            try:
                await websocket.send_json(jsonable_encoder(event))
            except Exception:
                self.disconnect(student_id, websocket)

    async def send_to_many(self, student_ids: set[int], event: dict):
        for student_id in student_ids:
            await self.send_to_student(student_id, event)


manager = ConnectionManager()


# =========================================================
# DATABASE AND AUTHENTICATION
# =========================================================

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_student(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    if credentials is None:
        raise HTTPException(status_code=401, detail="Please log in first")

    payload = decode_access_token(credentials.credentials)

    if payload is None:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    email = payload.get("sub")
    if not email:
        raise HTTPException(status_code=401, detail="Invalid token data")

    student = db.query(Student).filter(Student.email == email).first()

    if student is None:
        raise HTTPException(status_code=401, detail="Student not found")

    return student


def are_accepted_connections(
    db: Session,
    first_student_id: int,
    second_student_id: int,
) -> bool:
    connection = db.query(ConnectionRequest).filter(
        (
            (ConnectionRequest.sender_id == first_student_id)
            & (ConnectionRequest.receiver_id == second_student_id)
        )
        |
        (
            (ConnectionRequest.sender_id == second_student_id)
            & (ConnectionRequest.receiver_id == first_student_id)
        ),
        ConnectionRequest.status == "Accepted",
    ).first()

    return connection is not None


# =========================================================
# REQUEST SCHEMAS
# =========================================================

class StudentCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    college: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class StudentLogin(BaseModel):
    email: EmailStr
    password: str


class ProjectCreate(BaseModel):
    title: str = Field(min_length=3, max_length=150)
    description: str = Field(min_length=10)
    required_skills: str = Field(min_length=2, max_length=300)


class ProjectStatusUpdate(BaseModel):
    status: str


class ProjectUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=150)
    description: str | None = Field(default=None, min_length=10)
    required_skills: str | None = Field(default=None, min_length=2, max_length=300)


class ProjectApplicationCreate(BaseModel):
    message: str = Field(default="", max_length=500)


class StudentProfileUpdate(BaseModel):
    skills: str = Field(default="", max_length=500)
    department: str | None = Field(default=None, max_length=100)
    year_of_study: str | None = Field(default=None, max_length=30)
    interests: str = Field(default="", max_length=500)
    portfolio_url: str | None = Field(default=None, max_length=255)


class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=2000)


class ConnectionRequestCreate(BaseModel):
    receiver_id: int


# =========================================================
# RESPONSE SCHEMAS
# =========================================================

class ProjectResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str
    required_skills: str
    owner_id: int
    owner_name: str
    owner_college: str
    status: str
    created_at: datetime | None


class ProjectApplicationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    student_id: int
    message: str | None = None
    status: str
    created_at: datetime | None


class MessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sender_id: int
    receiver_id: int
    content: str
    is_read: bool
    created_at: datetime | None = None

class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=150)
    description: str | None = None
    assigned_to_id: int | None = None
    due_date: date | None = None

class TaskResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    title: str
    description: str | None = None
    assigned_to_id: int | None = None
    created_by_id: int
    status: str
    created_at: datetime | None = None
    due_date: date | None = None

class TaskStatusUpdate(BaseModel):
    status: str = Field(min_length=1, max_length=30)
class TaskAssignmentUpdate(BaseModel):
    assigned_to_id: int | None = None
class TaskCommentCreate(BaseModel):
    content: str = Field(min_length=1)


class TaskCommentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    task_id: int
    student_id: int
    content: str
    created_at: datetime | None = None
class ProjectApplicationDetailResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    student_id: int
    message: str | None = None
    status: str
    created_at: datetime | None
    student_name: str
    student_college: str


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    message: str
    type: str
    project_id: int | None = None
    is_read: bool
    created_at: datetime | None


class ConnectionRequestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sender_id: int
    receiver_id: int
    status: str
    created_at: datetime | None = None


class StudentDirectoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    college: str
    skills: str | None = ""
    department: str | None = None
    year_of_study: str | None = None
    interests: str | None = ""
    portfolio_url: str | None = None


class StudentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    college: str
    email: EmailStr
    skills: str | None = ""
    department: str | None = None
    year_of_study: str | None = None
    interests: str | None = ""
    portfolio_url: str | None = None


class SkillMatchResponse(BaseModel):
    score: int
    matched: list[str]
    related: list[str]
    missing: list[str]
    engine: str


class RecommendedProjectResponse(BaseModel):
    project: ProjectResponse
    match: SkillMatchResponse


class SuggestedTeammateResponse(BaseModel):
    student: StudentDirectoryResponse
    match: SkillMatchResponse


# =========================================================
# HELPER FUNCTIONS
# =========================================================

def format_project(project: Project, db: Session):
    owner = db.query(Student).filter(Student.id == project.owner_id).first()

    return {
        "id": project.id,
        "title": project.title,
        "description": project.description,
        "required_skills": project.required_skills,
        "owner_id": project.owner_id,
        "owner_name": owner.full_name if owner else "Unknown Student",
        "owner_college": owner.college if owner else "Unknown College",
        "status": project.status,
        "created_at": project.created_at,
    }


def format_student(student: Student):
    return {
        "id": student.id,
        "full_name": student.full_name,
        "college": student.college,
        "department": student.department,
        "year_of_study": student.year_of_study,
        "skills": student.skills,
        "interests": student.interests,
        "portfolio_url": student.portfolio_url,
    }


# =========================================================
# BASIC ROUTES
# =========================================================

@app.get("/")
def home():
    return {"message": "Welcome to SkillBridge Backend!"}


@app.get("/health")
def health_check():
    return {"status": "healthy"}


# =========================================================
# AUTHENTICATION
# =========================================================

@app.post("/register", response_model=StudentResponse, status_code=201)
def register_student(student: StudentCreate, db: Session = Depends(get_db)):
    existing_student = db.query(Student).filter(
        Student.email == str(student.email)
    ).first()

    if existing_student:
        raise HTTPException(status_code=409, detail="Email already registered")

    new_student = Student(
        full_name=student.full_name,
        college=student.college,
        email=str(student.email),
        hashed_password=hash_password(student.password),
    )

    try:
        db.add(new_student)
        db.commit()
        db.refresh(new_student)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Email already registered")

    return new_student


@app.post("/login")
def login_student(student: StudentLogin, db: Session = Depends(get_db)):
    existing_student = db.query(Student).filter(
        Student.email == str(student.email)
    ).first()

    if not existing_student or not verify_password(
        student.password, existing_student.hashed_password
    ):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    access_token = create_access_token(existing_student.email)

    return {
        "message": "Login successful",
        "access_token": access_token,
        "token_type": "bearer",
        # Full profile, so skills, department and so on are available right after login.
        "student": StudentResponse.model_validate(existing_student).model_dump(mode="json"),
    }


@app.get("/me", response_model=StudentResponse)
def read_current_student(current_student: Student = Depends(get_current_student)):
    """Return the logged-in student's profile. The frontend calls this on page load."""
    return current_student


# =========================================================
# PROJECT ROUTES
# =========================================================

@app.post("/projects", response_model=ProjectResponse, status_code=201)
def create_project(
    project: ProjectCreate,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    new_project = Project(
        title=project.title,
        description=project.description,
        required_skills=project.required_skills,
        owner_id=current_student.id,
    )

    db.add(new_project)
    db.commit()
    db.refresh(new_project)
    return format_project(new_project, db)


@app.get("/projects", response_model=list[ProjectResponse])
def get_all_projects(db: Session = Depends(get_db)):
    projects = db.query(Project).order_by(Project.created_at.desc()).all()
    return [format_project(project, db) for project in projects]


@app.get("/projects/mine", response_model=list[ProjectResponse])
def get_my_projects(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    projects = db.query(Project).filter(
        Project.owner_id == current_student.id
    ).order_by(Project.created_at.desc()).all()

    return [format_project(project, db) for project in projects]


@app.get("/projects/recommended", response_model=list[RecommendedProjectResponse])
def get_recommended_projects(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    """Open projects from other students, ranked by AI skill match."""
    projects = (
        db.query(Project)
        .filter(Project.status == "Open", Project.owner_id != current_student.id)
        .order_by(Project.created_at.desc())
        .all()
    )
    results = [
        {
            "project": format_project(project, db),
            "match": matching.match_skills(project.required_skills, current_student.skills).as_dict(),
        }
        for project in projects
    ]
    results.sort(key=lambda item: item["match"]["score"], reverse=True)
    return results


@app.get(
    "/projects/{project_id}/suggested-teammates",
    response_model=list[SuggestedTeammateResponse],
)
def get_suggested_teammates(
    project_id: int,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    """Students whose skills best cover a project. Only the owner can ask."""
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if project.owner_id != current_student.id:
        raise HTTPException(status_code=403, detail="Only the project owner can see suggestions")

    students = db.query(Student).filter(Student.id != current_student.id).all()
    results = [
        {
            "student": student,
            "match": matching.match_skills(project.required_skills, student.skills).as_dict(),
        }
        for student in students
    ]
    results.sort(key=lambda item: item["match"]["score"], reverse=True)
    return results[:10]


@app.put("/projects/{project_id}", response_model=ProjectResponse)
def update_project(
    project_id: int,
    project_data: ProjectUpdate,
    current_student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id).first()

    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    if project.owner_id != current_student.id:
        raise HTTPException(status_code=403, detail="Only the project owner can edit this project")

    update_data = project_data.model_dump(exclude_unset=True)

    if not update_data:
        raise HTTPException(status_code=400, detail="Please provide at least one field to update")

    for field, value in update_data.items():
        if value is None:
            raise HTTPException(status_code=400, detail=f"{field} cannot be empty")
        setattr(project, field, value)

    db.commit()
    db.refresh(project)
    return format_project(project, db)


@app.put("/projects/{project_id}/status")
def update_project_status(
    project_id: int,
    status_data: ProjectStatusUpdate,
    current_student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    if status_data.status not in ["Open", "Closed"]:
        raise HTTPException(status_code=400, detail="Status must be Open or Closed")

    project = db.query(Project).filter(Project.id == project_id).first()

    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    if project.owner_id != current_student.id:
        raise HTTPException(status_code=403, detail="Only the project owner can update its status")

    project.status = status_data.status
    db.commit()
    db.refresh(project)
    return format_project(project, db)


@app.delete("/projects/{project_id}")
def delete_project(
    project_id: int,
    current_student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id).first()

    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    if project.owner_id != current_student.id:
        raise HTTPException(status_code=403, detail="Only the project owner can delete this project")

    db.query(ProjectApplication).filter(
        ProjectApplication.project_id == project_id
    ).delete(synchronize_session=False)

    db.query(Notification).filter(
        Notification.project_id == project_id
    ).delete(synchronize_session=False)

    db.delete(project)
    db.commit()

    return {"message": "Project deleted successfully", "project_id": project_id}


# =========================================================
# STUDENT DIRECTORY AND PROFILE
# =========================================================

@app.get("/students", response_model=list[StudentDirectoryResponse])
def get_all_students(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    students = db.query(Student).filter(
        Student.id != current_student.id
    ).order_by(Student.full_name.asc()).all()

    return students


@app.put("/profile/me", response_model=StudentResponse)
def update_my_profile(
    profile: StudentProfileUpdate,
    current_student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    current_student.skills = profile.skills
    current_student.department = profile.department
    current_student.year_of_study = profile.year_of_study
    current_student.interests = profile.interests
    current_student.portfolio_url = profile.portfolio_url

    db.commit()
    db.refresh(current_student)
    return current_student


# =========================================================
# PROJECT APPLICATIONS
# =========================================================

@app.post(
    "/projects/{project_id}/apply",
    response_model=ProjectApplicationResponse,
    status_code=201,
)
def apply_to_project(
    project_id: int,
    application: ProjectApplicationCreate,
    current_student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id).first()

    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    if project.status == "Closed":
        raise HTTPException(
            status_code=400,
            detail="This project is currently closed and not accepting applications",
        )

    if project.owner_id == current_student.id:
        raise HTTPException(status_code=400, detail="You cannot apply to your own project")

    existing_application = db.query(ProjectApplication).filter(
        ProjectApplication.project_id == project_id,
        ProjectApplication.student_id == current_student.id,
    ).first()

    if existing_application:
        raise HTTPException(status_code=400, detail="You have already applied to this project")

    new_application = ProjectApplication(
        project_id=project_id,
        student_id=current_student.id,
        message=application.message,
        status="Pending",
    )

    new_notification = Notification(
        user_id=project.owner_id,
        message=f"{current_student.full_name} applied to your project '{project.title}'.",
        type="NewApplication",
        project_id=project.id,
        is_read=False,
    )

    db.add(new_application)
    db.add(new_notification)
    db.commit()
    db.refresh(new_application)
    return new_application


@app.get(
    "/projects/{project_id}/applications",
    response_model=list[ProjectApplicationDetailResponse],
)
def get_project_applications(
    project_id: int,
    current_student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id).first()

    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    if project.owner_id != current_student.id:
        raise HTTPException(status_code=403, detail="Only the project owner can view applications")

    applications = (
        db.query(ProjectApplication, Student)
        .join(Student, ProjectApplication.student_id == Student.id)
        .filter(ProjectApplication.project_id == project_id)
        .all()
    )

    return [
        {
            "id": application.id,
            "project_id": application.project_id,
            "student_id": application.student_id,
            "message": application.message,
            "status": application.status,
            "created_at": application.created_at,
            "student_name": student.full_name,
            "student_college": student.college,
        }
        for application, student in applications
    ]


@app.get("/applications/mine", response_model=list[ProjectApplicationResponse])
def get_my_applications(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    return db.query(ProjectApplication).filter(
        ProjectApplication.student_id == current_student.id
    ).all()


@app.put("/applications/{application_id}/status")
def update_application_status(
    application_id: int,
    status: str,
    current_student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    if status not in ["Accepted", "Rejected"]:
        raise HTTPException(status_code=400, detail="Status must be Accepted or Rejected")

    application = db.query(ProjectApplication).filter(
        ProjectApplication.id == application_id
    ).first()

    if application is None:
        raise HTTPException(status_code=404, detail="Application not found")

    project = db.query(Project).filter(Project.id == application.project_id).first()

    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    if project.owner_id != current_student.id:
        raise HTTPException(
            status_code=403,
            detail="Only the project owner can update application status",
        )

    if application.status != "Pending":
        raise HTTPException(status_code=400, detail="This application has already been processed")

    # Update the application status (this was incorrectly indented in the old code).
    application.status = status

    new_notification = Notification(
        user_id=application.student_id,
        message=f"Your application for '{project.title}' was {status.lower()}.",
        type=f"Application{status}",
        project_id=project.id,
        is_read=False,
    )

    db.add(new_notification)
    db.commit()
    db.refresh(application)

    return {
        "message": f"Application {status.lower()} successfully",
        "application_id": application.id,
        "status": application.status,
    }


# =========================================================
# NOTIFICATION APIs
# =========================================================

@app.get("/notifications", response_model=list[NotificationResponse])
def get_notifications(
    current_student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    return db.query(Notification).filter(
        Notification.user_id == current_student.id
    ).order_by(Notification.created_at.desc()).all()


@app.get("/notifications/unread-count")
def get_unread_notification_count(
    current_student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    count = db.query(Notification).filter(
        Notification.user_id == current_student.id,
        Notification.is_read.is_(False),
    ).count()

    return {"unread_count": count}


@app.put("/notifications/{notification_id}/read")
def mark_notification_as_read(
    notification_id: int,
    current_student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    notification = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.user_id == current_student.id,
    ).first()

    if notification is None:
        raise HTTPException(status_code=404, detail="Notification not found")

    notification.is_read = True
    db.commit()
    db.refresh(notification)

    return {
        "message": "Notification marked as read",
        "notification_id": notification.id,
        "is_read": notification.is_read,
    }


@app.put("/notifications/read-all")
def mark_all_notifications_as_read(
    current_student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    db.query(Notification).filter(
        Notification.user_id == current_student.id,
        Notification.is_read.is_(False),
    ).update({Notification.is_read: True}, synchronize_session=False)

    db.commit()
    return {"message": "All notifications marked as read"}


# =========================================================
# CONNECTION REQUEST APIs
# =========================================================

@app.post("/connections/request", response_model=ConnectionRequestResponse)
def send_connection_request(
    request: ConnectionRequestCreate,
    current_student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    if request.receiver_id == current_student.id:
        raise HTTPException(status_code=400, detail="You cannot send a request to yourself")

    receiver = db.query(Student).filter(Student.id == request.receiver_id).first()

    if receiver is None:
        raise HTTPException(status_code=404, detail="Student not found")

    existing_request = db.query(ConnectionRequest).filter(
        (
            (ConnectionRequest.sender_id == current_student.id)
            & (ConnectionRequest.receiver_id == request.receiver_id)
        )
        |
        (
            (ConnectionRequest.sender_id == request.receiver_id)
            & (ConnectionRequest.receiver_id == current_student.id)
        ),
        ConnectionRequest.status.in_(["Pending", "Accepted"]),
    ).first()

    if existing_request:
        raise HTTPException(
            status_code=400,
            detail="A pending request or connection already exists",
        )

    new_request = ConnectionRequest(
        sender_id=current_student.id,
        receiver_id=request.receiver_id,
        status="Pending",
    )

    notification = Notification(
        user_id=request.receiver_id,
        message=f"{current_student.full_name} sent you a connection request",
        type="ConnectionRequest",
        project_id=None,
        is_read=False,
    )

    db.add(new_request)
    db.add(notification)
    db.commit()
    db.refresh(new_request)
    return new_request


@app.get(
    "/connections/requests/received",
    response_model=list[ConnectionRequestResponse],
)
def get_received_connection_requests(
    current_student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    return db.query(ConnectionRequest).filter(
        ConnectionRequest.receiver_id == current_student.id,
        ConnectionRequest.status == "Pending",
    ).order_by(ConnectionRequest.created_at.desc()).all()


@app.get(
    "/connections/requests/sent",
    response_model=list[ConnectionRequestResponse],
)
def get_sent_connection_requests(
    current_student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    return db.query(ConnectionRequest).filter(
        ConnectionRequest.sender_id == current_student.id
    ).order_by(ConnectionRequest.created_at.desc()).all()


@app.put("/connections/requests/{request_id}/status")
def update_connection_request_status(
    request_id: int,
    status: str,
    current_student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    if status not in ["Accepted", "Rejected"]:
        raise HTTPException(status_code=400, detail="Status must be Accepted or Rejected")

    connection_request = db.query(ConnectionRequest).filter(
        ConnectionRequest.id == request_id
    ).first()

    if connection_request is None:
        raise HTTPException(status_code=404, detail="Connection request not found")

    if connection_request.receiver_id != current_student.id:
        raise HTTPException(status_code=403, detail="Only the receiver can update this request")

    if connection_request.status != "Pending":
        raise HTTPException(status_code=400, detail="This request has already been processed")

    connection_request.status = status

    if status == "Accepted":
        notification = Notification(
            user_id=connection_request.sender_id,
            message=f"{current_student.full_name} accepted your connection request",
            type="ConnectionAccepted",
            project_id=None,
            is_read=False,
        )
        db.add(notification)

    db.commit()

    return {
        "message": f"Connection request {status.lower()} successfully",
        "request_id": connection_request.id,
        "status": connection_request.status,
    }


@app.get("/connections")
def get_my_connections(
    current_student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    connections = db.query(ConnectionRequest).filter(
        (
            (ConnectionRequest.sender_id == current_student.id)
            | (ConnectionRequest.receiver_id == current_student.id)
        ),
        ConnectionRequest.status == "Accepted",
    ).all()

    connected_student_ids = []
    for connection in connections:
        if connection.sender_id == current_student.id:
            connected_student_ids.append(connection.receiver_id)
        else:
            connected_student_ids.append(connection.sender_id)

    if not connected_student_ids:
        return []

    students = db.query(Student).filter(
        Student.id.in_(connected_student_ids)
    ).all()

    return [format_student(student) for student in students]


# =========================================================
# MESSAGING REST APIs
# =========================================================

@app.post("/messages/{receiver_id}", response_model=MessageResponse)
async def send_message(
    receiver_id: int,
    message: MessageCreate,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    if receiver_id == current_student.id:
        raise HTTPException(status_code=400, detail="You cannot message yourself")

    receiver = db.query(Student).filter(Student.id == receiver_id).first()

    if receiver is None:
        raise HTTPException(status_code=404, detail="Student not found")

    if not are_accepted_connections(db, current_student.id, receiver_id):
        raise HTTPException(
            status_code=403,
            detail="You can only message accepted connections",
        )

    cleaned_content = message.content.strip()
    if not cleaned_content:
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    new_message = Message(
        sender_id=current_student.id,
        receiver_id=receiver_id,
        content=cleaned_content,
    )

    db.add(new_message)

    # Also create an in-app notification for the receiver.
    new_notification = Notification(
        user_id=receiver_id,
        message=f"{current_student.full_name} sent you a message",
        type="NewMessage",
        project_id=None,
        is_read=False,
    )
    db.add(new_notification)

    db.commit()
    db.refresh(new_message)

    message_data = jsonable_encoder(new_message)

    # Deliver the message instantly to the receiver if they are connected.
    await manager.send_to_student(
        receiver_id,
        {"type": "new_message", "message": message_data},
    )

    # Notify sender's other open tabs/devices too.
    await manager.send_to_student(
        current_student.id,
        {"type": "message_sent", "message": message_data},
    )

    return new_message


# Keep this route above /messages/{student_id}, so the fixed path is
# registered before the dynamic integer path.
@app.get("/messages/unread-count")
def get_unread_message_count(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    unread_count = db.query(Message).filter(
        Message.receiver_id == current_student.id,
        Message.is_read.is_(False),
    ).count()

    return {"unread_count": unread_count}


@app.get("/messages/{student_id}", response_model=list[MessageResponse])
def get_conversation(
    student_id: int,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    if student_id == current_student.id:
        raise HTTPException(status_code=400, detail="Invalid student ID")

    student = db.query(Student).filter(Student.id == student_id).first()

    if student is None:
        raise HTTPException(status_code=404, detail="Student not found")

    if not are_accepted_connections(db, current_student.id, student_id):
        raise HTTPException(
            status_code=403,
            detail="You can only view conversations with accepted connections",
        )

    return db.query(Message).filter(
        (
            (Message.sender_id == current_student.id)
            & (Message.receiver_id == student_id)
        )
        |
        (
            (Message.sender_id == student_id)
            & (Message.receiver_id == current_student.id)
        )
    ).order_by(Message.created_at.asc(), Message.id.asc()).all()


@app.put("/messages/{student_id}/read")
async def mark_messages_as_read(
    student_id: int,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    student = db.query(Student).filter(Student.id == student_id).first()

    if student is None:
        raise HTTPException(status_code=404, detail="Student not found")

    if not are_accepted_connections(db, current_student.id, student_id):
        raise HTTPException(
            status_code=403,
            detail="You can only read messages from accepted connections",
        )

    unread_messages = db.query(Message).filter(
        Message.sender_id == student_id,
        Message.receiver_id == current_student.id,
        Message.is_read.is_(False),
    ).all()

    if unread_messages:
        for message in unread_messages:
            message.is_read = True

        db.commit()

        # Tell the original sender that their messages have been read.
        read_message_ids = [message.id for message in unread_messages]
        await manager.send_to_student(
            student_id,
            {
                "type": "messages_read",
                "reader_id": current_student.id,
                "message_ids": read_message_ids,
            },
        )

    return {"message": "Messages marked as read successfully"}


# =========================================================
# WEBSOCKET CHAT ENDPOINT
# =========================================================

@app.websocket("/ws/messages/{student_id}")
async def websocket_messages(
    websocket: WebSocket,
    student_id: int,
    token: str,
):
    """
    Connect to the chat with:
    ws://127.0.0.1:8000/ws/messages/OTHER_STUDENT_ID?token=ACCESS_TOKEN

    The token is supplied as a query parameter because the browser's
    WebSocket API does not support setting an Authorization header.
    """

    db = SessionLocal()
    current_student = None

    try:
        payload = decode_access_token(token)

        if payload is None or not payload.get("sub"):
            await websocket.close(code=1008, reason="Invalid or expired token")
            return

        current_student = db.query(Student).filter(
            Student.email == payload["sub"]
        ).first()

        if current_student is None:
            await websocket.close(code=1008, reason="Student not found")
            return

        if student_id == current_student.id:
            await websocket.close(code=1008, reason="Invalid chat participant")
            return

        other_student = db.query(Student).filter(
            Student.id == student_id
        ).first()

        if other_student is None:
            await websocket.close(code=1008, reason="Student not found")
            return

        if not are_accepted_connections(db, current_student.id, student_id):
            await websocket.close(
                code=1008,
                reason="You can only chat with accepted connections",
            )
            return

        await manager.connect(current_student.id, websocket)

        await websocket.send_json({
            "type": "connected",
            "student_id": current_student.id,
            "chat_with": student_id,
        })

        while True:
            # The REST API saves messages. This socket stays open to receive
            # events such as new_message and messages_read.
            await websocket.receive_text()

    except WebSocketDisconnect:
        pass
    except Exception:
        try:
            await websocket.close(code=1011, reason="WebSocket error")
        except Exception:
            pass
    finally:
        if current_student is not None:
            manager.disconnect(current_student.id, websocket)
        db.close()

@app.post("/projects/{project_id}/tasks", response_model=TaskResponse)
def create_task(
    project_id: int,
    task_data: TaskCreate,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    # Check whether the project exists
    project = db.query(Project).filter(
        Project.id == project_id
    ).first()

    if not project:
        raise HTTPException(
            status_code=404,
            detail="Project not found"
        )

    # Only the project owner can create tasks
    if project.owner_id != current_student.id:
        raise HTTPException(
            status_code=403,
            detail="Only the project owner can create tasks"
        )

    # Check whether the assigned student belongs to the project team
    if task_data.assigned_to_id is not None:
        if task_data.assigned_to_id != project.owner_id:
            application = db.query(ProjectApplication).filter(
                ProjectApplication.project_id == project_id,
                ProjectApplication.student_id == task_data.assigned_to_id,
                ProjectApplication.status == "Accepted"
            ).first()

            if not application:
                raise HTTPException(
                    status_code=400,
                    detail="Student is not an accepted team member"
                )

    # Create the task
    new_task = Task(
        project_id=project_id,
        title=task_data.title.strip(),
        description=task_data.description,
        assigned_to_id=task_data.assigned_to_id,
        created_by_id=current_student.id,
        status="To Do",
        due_date=task_data.due_date
    )

    db.add(new_task)
    db.commit()
    db.refresh(new_task)

    return new_task

@app.get("/projects/{project_id}/tasks", response_model=list[TaskResponse])
def get_project_tasks(
    project_id: int,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    # Check whether the project exists
    project = db.query(Project).filter(
        Project.id == project_id
    ).first()

    if not project:
        raise HTTPException(
            status_code=404,
            detail="Project not found"
        )

    # Only the owner and accepted team members can view tasks
    if project.owner_id != current_student.id:
        application = db.query(ProjectApplication).filter(
            ProjectApplication.project_id == project_id,
            ProjectApplication.student_id == current_student.id,
            ProjectApplication.status == "Accepted"
        ).first()

        if not application:
            raise HTTPException(
                status_code=403,
                detail="You are not a member of this project team"
            )

    tasks = db.query(Task).filter(
        Task.project_id == project_id
    ).order_by(Task.created_at.desc()).all()

    return tasks

@app.put("/tasks/{task_id}/status", response_model=TaskResponse)
def update_task_status(
    task_id: int,
    status_data: TaskStatusUpdate,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    # Find the task
    task = db.query(Task).filter(
        Task.id == task_id
    ).first()

    if not task:
        raise HTTPException(
            status_code=404,
            detail="Task not found"
        )

    # Find the project
    project = db.query(Project).filter(
        Project.id == task.project_id
    ).first()

    if not project:
        raise HTTPException(
            status_code=404,
            detail="Project not found"
        )

    # Check whether the student belongs to the project team
    if project.owner_id != current_student.id:
        application = db.query(ProjectApplication).filter(
            ProjectApplication.project_id == project.id,
            ProjectApplication.student_id == current_student.id,
            ProjectApplication.status == "Accepted"
        ).first()

        if not application:
            raise HTTPException(
                status_code=403,
                detail="You are not a member of this project team"
            )

    # Validate status
    allowed_statuses = ["To Do", "In Progress", "Completed"]

    if status_data.status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail="Invalid task status"
        )

    task.status = status_data.status

    db.commit()
    db.refresh(task)

    return task
@app.put("/tasks/{task_id}/assignment", response_model=TaskResponse)
def update_task_assignment(
    task_id: int,
    assignment_data: TaskAssignmentUpdate,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    task = db.query(Task).filter(Task.id == task_id).first()

    if not task:
        raise HTTPException(
            status_code=404,
            detail="Task not found"
        )

    project = db.query(Project).filter(
        Project.id == task.project_id
    ).first()

    if not project or project.owner_id != current_student.id:
        raise HTTPException(
            status_code=403,
            detail="Only the project owner can reassign tasks"
        )

    assigned_to_id = assignment_data.assigned_to_id

    if assigned_to_id is not None and assigned_to_id != project.owner_id:
        accepted_member = db.query(ProjectApplication).filter(
            ProjectApplication.project_id == task.project_id,
            ProjectApplication.student_id == assigned_to_id,
            ProjectApplication.status == "Accepted"
        ).first()

        if not accepted_member:
            raise HTTPException(
                status_code=400,
                detail="Student is not an accepted project member"
            )

    task.assigned_to_id = assigned_to_id

    db.commit()
    db.refresh(task)

    return task
@app.get("/tasks/assigned", response_model=list[TaskResponse])
def get_my_assigned_tasks(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    tasks = (
        db.query(Task)
        .filter(Task.assigned_to_id == current_student.id)
        .order_by(Task.created_at.desc())
        .all()
    )

    return tasks
@app.post(
    "/tasks/{task_id}/comments",
    response_model=TaskCommentResponse
)
def create_task_comment(
    task_id: int,
    comment_data: TaskCommentCreate,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    task = db.query(Task).filter(Task.id == task_id).first()

    if not task:
        raise HTTPException(
            status_code=404,
            detail="Task not found"
        )

    project = db.query(Project).filter(
        Project.id == task.project_id
    ).first()

    if not project:
        raise HTTPException(
            status_code=404,
            detail="Project not found"
        )

    is_owner = project.owner_id == current_student.id

    is_accepted_member = db.query(Application).filter(
        Application.project_id == project.id,
        Application.student_id == current_student.id,
        Application.status == "Accepted"
    ).first() is not None

    if not is_owner and not is_accepted_member:
        raise HTTPException(
            status_code=403,
            detail="Only project team members can comment"
        )

    content = comment_data.content.strip()

    if not content:
        raise HTTPException(
            status_code=400,
            detail="Comment cannot be empty"
        )

    new_comment = TaskComment(
        task_id=task_id,
        student_id=current_student.id,
        content=content
    )

    db.add(new_comment)
    db.commit()
    db.refresh(new_comment)

    return new_comment


@app.get(
    "/tasks/{task_id}/comments",
    response_model=list[TaskCommentResponse]
)
def get_task_comments(
    task_id: int,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    task = db.query(Task).filter(Task.id == task_id).first()

    if not task:
        raise HTTPException(
            status_code=404,
            detail="Task not found"
        )

    project = db.query(Project).filter(
        Project.id == task.project_id
    ).first()

    if not project:
        raise HTTPException(
            status_code=404,
            detail="Project not found"
        )

    is_owner = project.owner_id == current_student.id

    is_accepted_member = db.query(Application).filter(
        Application.project_id == project.id,
        Application.student_id == current_student.id,
        Application.status == "Accepted"
    ).first() is not None

    if not is_owner and not is_accepted_member:
        raise HTTPException(
            status_code=403,
            detail="Only project team members can view comments"
        )

    comments = db.query(TaskComment).filter(
        TaskComment.task_id == task_id
    ).order_by(TaskComment.created_at.asc()).all()

    return comments