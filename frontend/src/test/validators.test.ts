import { describe, expect, it } from 'vitest';
import {
  validateEmail,
  validateGitHubRepoUrl,
  validateRegisterPassword,
  validateUsername,
} from '../utils/validators';

describe('validators', () => {
  it('validates username rules matching backend regex and length', () => {
    expect(validateUsername('ab')).not.toBeNull();
    expect(validateUsername('dev user!')).not.toBeNull();
    expect(validateUsername('developer_01.a-b')).toBeNull();
  });

  it('validates email format', () => {
    expect(validateEmail('not-an-email')).not.toBeNull();
    expect(validateEmail('developer@example.com')).toBeNull();
  });

  it('enforces bcrypt 72-byte UTF-8 limit on passwords', () => {
    expect(validateRegisterPassword('short')).not.toBeNull();
    expect(validateRegisterPassword('validpass123')).toBeNull();
    // 25 3-byte UTF-8 characters = 25 chars (< 72) but 75 bytes (> 72)
    const multiByte = '€'.repeat(25);
    expect(multiByte.length).toBe(25);
    expect(validateRegisterPassword(multiByte)).toContain('72 UTF-8 bytes');
  });

  it('validates GitHub repository URLs matching backend rules', () => {
    expect(validateGitHubRepoUrl('')).toBeNull();
    expect(validateGitHubRepoUrl('https://github.com/org/syncmind')).toBeNull();
    expect(validateGitHubRepoUrl('https://gitlab.com/org/syncmind')).not.toBeNull();
    expect(validateGitHubRepoUrl('https://github.com/org')).not.toBeNull();
    expect(validateGitHubRepoUrl('https://github.com/org/repo name')).not.toBeNull();
  });
});
