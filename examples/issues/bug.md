# Login fails for emails with a plus sign
labels: bug

## Problem
Users whose email contains `+` (for example `ana+work@example.com`) cannot log in. About 3% of sign-ins
on mobile fail this way according to the auth error dashboard.

## Scope
Fix email normalization in the auth service's login handler.

## Steps to reproduce
1. Create an account with `ana+work@example.com`
2. Log out, then log in with the same email and the correct password

## Expected
Login succeeds and the user lands on /home.

## Actual
The API returns 401 "invalid credentials" because `+` is decoded as a space.

## Acceptance criteria
- [ ] Logging in with `ana+work@example.com` and the right password returns 200 and a session cookie
- [ ] A regression test covers emails with `+`, `.` and uppercase letters
