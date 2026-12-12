"""Business logic and domain services."""

from app.services.ai_chat_service import (
    AIChatProvider,
    RemoteAIChatProvider,
    analyze_project_ai_progress,
    build_project_ai_context,
    detect_project_ai_gaps,
    explain_project_github_changes,
    generate_project_ai_tasks,
    get_ai_chat_provider,
    map_team_role_to_ai_role,
    send_project_ai_chat,
    summarize_project_discussions,
    sync_project_ai_context,
)
from app.services.ai_service import (
    check_ai_service_health,
    create_ai_http_client,
    request_ai_service,
)
from app.services.auth_service import authenticate_user, register_user
from app.services.github_service import (
    fetch_public_github_activity,
    fetch_public_repository,
    get_project_github_activity,
    get_project_github_activity_safe,
    get_project_github_info,
    parse_github_owner_repo,
)
from app.services.message_service import (
    create_message,
    delete_message,
    get_message_detail,
    list_project_messages,
)
from app.services.project_service import (
    create_project,
    delete_project,
    get_project_detail,
    list_user_projects,
    update_project,
)
from app.services.task_service import (
    create_task,
    delete_task,
    get_task_detail,
    list_project_tasks,
    update_task,
)
from app.services.team_service import (
    add_team_member,
    create_team,
    get_team_detail,
    list_user_teams,
    remove_team_member,
)

__all__ = [
    "check_ai_service_health",
    "create_ai_http_client",
    "request_ai_service",
    "AIChatProvider",
    "RemoteAIChatProvider",
    "build_project_ai_context",
    "get_ai_chat_provider",
    "map_team_role_to_ai_role",
    "send_project_ai_chat",
    "sync_project_ai_context",
    "summarize_project_discussions",
    "generate_project_ai_tasks",
    "analyze_project_ai_progress",
    "explain_project_github_changes",
    "detect_project_ai_gaps",
    "register_user",
    "authenticate_user",
    "create_team",
    "list_user_teams",
    "get_team_detail",
    "add_team_member",
    "remove_team_member",
    "create_project",
    "list_user_projects",
    "get_project_detail",
    "update_project",
    "delete_project",
    "create_message",
    "list_project_messages",
    "get_message_detail",
    "delete_message",
    "create_task",
    "list_project_tasks",
    "get_task_detail",
    "update_task",
    "delete_task",
    "parse_github_owner_repo",
    "fetch_public_repository",
    "fetch_public_github_activity",
    "get_project_github_info",
    "get_project_github_activity",
    "get_project_github_activity_safe",
]
