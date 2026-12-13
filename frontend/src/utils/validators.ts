const USERNAME_REGEX = /^[a-zA-Z0-9_.-]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getUtf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function validateUsername(raw: string): string | null {
  const value = raw.trim();
  if (value.length < 3 || value.length > 50) {
    return 'Username must be between 3 and 50 characters.';
  }
  if (!USERNAME_REGEX.test(value)) {
    return 'Username may only contain letters, numbers, underscores (_), dots (.), and hyphens (-).';
  }
  return null;
}

export function validateEmail(raw: string): string | null {
  const value = raw.trim();
  if (!value || !EMAIL_REGEX.test(value)) {
    return 'Enter a valid email address.';
  }
  return null;
}

export function validateRegisterPassword(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters.';
  }
  if (password.length > 72 || getUtf8ByteLength(password) > 72) {
    return 'Password must be at most 72 UTF-8 bytes.';
  }
  return null;
}

export function validateLoginPassword(password: string): string | null {
  if (password.length < 1) {
    return 'Password is required.';
  }
  if (password.length > 72 || getUtf8ByteLength(password) > 72) {
    return 'Password must be at most 72 UTF-8 bytes.';
  }
  return null;
}

export function validateTeamName(raw: string): string | null {
  const value = raw.trim();
  if (value.length < 1 || value.length > 100) {
    return 'Team name must be between 1 and 100 characters.';
  }
  return null;
}

export function validateProjectName(raw: string): string | null {
  const value = raw.trim();
  if (value.length < 1 || value.length > 150) {
    return 'Project name must be between 1 and 150 characters.';
  }
  return null;
}

export function validateGitHubRepoUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  if (/\s/.test(trimmed)) {
    return 'GitHub repository URL must not contain spaces.';
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return 'Enter a valid URL (for example, https://github.com/owner/repo).';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return 'GitHub repository URL must start with http:// or https://.';
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== 'github.com' && host !== 'www.github.com') {
    return 'GitHub repository URL must point to github.com.';
  }
  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length < 2) {
    return 'GitHub repository URL must include both owner and repository name.';
  }
  const owner = segments[0].trim();
  const repo = segments[1].trim().replace(/\.git$/, '');
  if (!owner || !repo) {
    return 'GitHub repository URL must include both owner and repository name.';
  }
  return null;
}

export function validateTaskTitle(raw: string): string | null {
  const value = raw.trim();
  if (value.length < 1 || value.length > 200) {
    return 'Task title must be between 1 and 200 characters.';
  }
  return null;
}

