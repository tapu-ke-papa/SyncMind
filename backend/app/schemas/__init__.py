"""Pydantic request and response schemas."""

from app.schemas.ai import (
    AIChatContextPayload,
    AIChatDiscussionItem,
    AIChatRequest,
    AIChatResponse,
    AIChatTaskItem,
    AIGitHubActivityContext,
    AIHealthResponse,
    AIServiceStatus,
    AIUpstreamChatRequest,
    AIUserRole,
)
from app.schemas.auth import (
    TokenResponse,
    UserLoginRequest,
    UserRegisterRequest,
    UserResponse,
)
from app.schemas.github import GitHubRepositoryResponse
from app.schemas.message import (
    MessageAuthorResponse,
    MessageCreateRequest,
    MessageResponse,
)
from app.schemas.project import (
    ProjectCreateRequest,
    ProjectDetailResponse,
    ProjectResponse,
    ProjectTeamInfo,
    ProjectUpdateRequest,
)
from app.schemas.task import (
    TaskAssigneeResponse,
    TaskCreateRequest,
    TaskPriority,
    TaskResponse,
    TaskStatus,
    TaskUpdateRequest,
)
from app.schemas.team import (
    TeamCreateRequest,
    TeamDetailResponse,
    TeamMemberAddRequest,
    TeamMemberResponse,
    TeamSummaryResponse,
)

__all__ = [
    "AIServiceStatus",
    "AIHealthResponse",
    "AIUserRole",
    "AIChatRequest",
    "AIChatDiscussionItem",
    "AIChatTaskItem",
    "AIGitHubActivityContext",
    "AIChatContextPayload",
    "AIUpstreamChatRequest",
    "AIChatResponse",
    "UserRegisterRequest",
    "UserLoginRequest",
    "UserResponse",
    "TokenResponse",
    "TeamCreateRequest",
    "TeamMemberAddRequest",
    "TeamMemberResponse",
    "TeamSummaryResponse",
    "TeamDetailResponse",
    "ProjectCreateRequest",
    "ProjectUpdateRequest",
    "ProjectTeamInfo",
    "ProjectResponse",
    "ProjectDetailResponse",
    "MessageCreateRequest",
    "MessageAuthorResponse",
    "MessageResponse",
    "TaskStatus",
    "TaskPriority",
    "TaskCreateRequest",
    "TaskUpdateRequest",
    "TaskAssigneeResponse",
    "TaskResponse",
    "GitHubRepositoryResponse",
]
