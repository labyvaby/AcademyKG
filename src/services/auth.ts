import { API_BASE_URL, apiFetch, clearBranchFilter, tokenStorage } from "../utility/apiClient";

export interface LoginResponse {
  data?: { access?: string; refresh?: string };
  access?: string;
  refresh?: string;
}

export interface VerifyResponse {
  data?: {
    accessToken?: string;
    refreshToken?: string;
    access?: string;
    refresh?: string;
    success?: boolean;
  };
  access?: string;
  refresh?: string;
}

export interface TokenRefreshResponse {
  data?: { access: string };
  access?: string;
}

/**
 * Вход паролем и проверка SMS-кода — без клиентского rate-limit apiFetch.
 * Он считал любые запросы, в том числе успешные входы, и после 5 за 5 минут
 * (смена сотрудников за общим компьютером, повторный вход) показывал
 * «Слишком много неудачных попыток», не обращаясь к серверу. Подбор пароля
 * ограничивают счётчик неудачных попыток на странице входа и сервер
 * (throttle + блокировка по логину). Запрос SMS-кода (это деньги) — под лимитом.
 */
const SKIP_CLIENT_LIMIT_FOR_LOGIN = true;

/**
 * Шаг 1: Запрос SMS-кода на телефон.
 * POST /api/v1/auth/login/
 * Body: { phoneNumber: string }
 */
export async function requestSmsCode(
  phoneNumber: string,
  purpose: SmsLoginPurpose = "login"
): Promise<void> {
  await apiFetch("/api/v1/auth/login/", {
    method: "POST",
    body: JSON.stringify({ phoneNumber, purpose }),
  }, true);
}

/** login — обычный вход по коду; reset — «Забыли пароль?»: после входа сервер
 *  ставит mustChangePassword, и RequireAuth показывает экран нового пароля. */
export type SmsLoginPurpose = "login" | "reset";

/** Флаг вкладки: вошли через «Забыли пароль?» — экран смены пишет другой текст. */
export const PASSWORD_RESET_FLOW_KEY = "password_reset_flow";

/**
 * Шаг 2: Подтверждение SMS-кода.
 * POST /api/v1/auth/verify/
 * Body: { phoneNumber, code, purpose: "login" }
 * Response: { data: { access, refresh } }
 */
export async function verifySmsCode(
  phoneNumber: string,
  code: string,
  purpose: SmsLoginPurpose = "login"
): Promise<{ access: string; refresh: string }> {
  const res = await apiFetch<VerifyResponse>(
    "/api/v1/auth/verify/",
    {
      method: "POST",
      body: JSON.stringify({ phoneNumber, code, purpose }),
    },
    true,
    SKIP_CLIENT_LIMIT_FOR_LOGIN
  );

  const access = res?.data?.accessToken ?? res?.data?.access ?? res?.access ?? "";
  const refresh = res?.data?.refreshToken ?? res?.data?.refresh ?? res?.refresh ?? "";

  if (!access || !refresh) {
    throw new Error("Не удалось получить токены авторизации");
  }

  tokenStorage.set(access, refresh);
  return { access, refresh };
}

/**
 * Вход по Email и паролю.
 * POST /api/v1/auth/login/password/
 * Body: { email, password }
 */
export async function loginWithEmail(
  email: string,
  password: string
): Promise<{ access: string; refresh: string }> {
  const res = await apiFetch<VerifyResponse>(
    "/api/v1/auth/login/password/",
    {
      method: "POST",
      body: JSON.stringify({ email, password }),
    },
    true,
    SKIP_CLIENT_LIMIT_FOR_LOGIN
  );

  const access = res?.data?.accessToken ?? res?.data?.access ?? res?.access ?? "";
  const refresh = res?.data?.refreshToken ?? res?.data?.refresh ?? res?.refresh ?? "";

  if (!access || !refresh) {
    throw new Error("Не удалось получить токены авторизации");
  }

  tokenStorage.set(access, refresh);
  return { access, refresh };
}

/**
 * Вход по номеру телефона и паролю.
 * POST /api/v1/auth/login/password/
 * Body: { phoneNumber, password }
 * Новым сотрудникам выдают стандартный пароль: после входа с ним
 * users/me отдаёт mustChangePassword=true и RequireAuth показывает смену пароля.
 */
export async function loginWithPhone(
  phoneNumber: string,
  password: string
): Promise<{ access: string; refresh: string }> {
  const res = await apiFetch<VerifyResponse>(
    "/api/v1/auth/login/password/",
    {
      method: "POST",
      body: JSON.stringify({ phoneNumber, password }),
    },
    true,
    SKIP_CLIENT_LIMIT_FOR_LOGIN
  );

  const access = res?.data?.accessToken ?? res?.data?.access ?? res?.access ?? "";
  const refresh = res?.data?.refreshToken ?? res?.data?.refresh ?? res?.refresh ?? "";

  if (!access || !refresh) {
    throw new Error("Не удалось получить токены авторизации");
  }

  tokenStorage.set(access, refresh);
  return { access, refresh };
}

/**
 * Запрос сброса пароля.
 * POST /api/v1/auth/reset-password/request/
 * Body: { email, redirectUrl }
 */
export async function requestPasswordReset(email: string, redirectUrl?: string): Promise<void> {
  await apiFetch("/api/v1/auth/reset-password/request/", {
    method: "POST",
    body: JSON.stringify({ email, redirectUrl }),
  }, true);
}

/**
 * Подтверждение нового пароля.
 * POST /api/v1/auth/reset-password/confirm/
 * Body: { uid, token, newPassword, passwordConfirm }
 */
export async function confirmPasswordReset(
  uid: string,
  token: string,
  newPassword: string,
  passwordConfirm: string
): Promise<void> {
  await apiFetch("/api/v1/auth/reset-password/confirm/", {
    method: "POST",
    body: JSON.stringify({ uid, token, newPassword, passwordConfirm }),
  }, true);
}

import { clearPermissions } from "../hooks/usePermissions";

/**
 * Выход из аккаунта.
 * Инвалидирует сессию на сервере (POST /auth/logout/), затем очищает локальные токены.
 * Вызов — fire-and-forget: даже если сервер недоступен, локальные токены очищаются.
 */
export function logout(): void {
  const access = tokenStorage.getAccess();
  const refresh = tokenStorage.getRefresh();

  // Сначала чистим локально — UI не должен ждать ответа сервера
  tokenStorage.clear();
  clearPermissions();
  clearBranchFilter();

  // Инвалидируем сессию на сервере в фоне
  if (access && refresh) {
    fetch(`${API_BASE_URL}/api/v1/auth/logout/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${access}`,
      },
      body: JSON.stringify({ refreshToken: refresh }),
    }).catch(() => { /* игнорируем — токены уже очищены локально */ });
  }
}

/**
 * SMS-код для смены пароля без текущего (сотрудники входят по SMS и пароля не знают).
 * POST /api/v1/auth/change-password/code/
 * Код уходит на телефон текущего пользователя; повтор — не чаще раза в минуту.
 */
export async function requestPasswordChangeCode(): Promise<void> {
  await apiFetch("/api/v1/auth/change-password/code/", { method: "POST" });
}

/**
 * Смена пароля.
 * POST /api/v1/auth/change-password/
 * Подтверждение — текущий пароль либо код из requestPasswordChangeCode().
 * После успеха refresh-токены инвалидируются на сервере — нужна повторная авторизация.
 */
export async function changePassword(
  confirmation: { oldPassword: string } | { smsCode: string },
  newPassword: string,
  passwordConfirm: string
): Promise<void> {
  await apiFetch("/api/v1/auth/change-password/", {
    method: "POST",
    body: JSON.stringify({ ...confirmation, newPassword, passwordConfirm }),
  });
}

/**
 * Смена стандартного пароля (users/me: mustChangePassword=true).
 * Текущий пароль сервер в этом состоянии не спрашивает. Смена отзывает
 * refresh-токены, поэтому сразу входим заново новым паролем.
 */
export async function changeStartingPassword(
  phoneNumber: string,
  newPassword: string,
  passwordConfirm: string
): Promise<void> {
  await apiFetch("/api/v1/auth/change-password/", {
    method: "POST",
    body: JSON.stringify({ newPassword, passwordConfirm }),
  });
  await loginWithPhone(phoneNumber, newPassword);
}

/**
 * Проверяет, авторизован ли пользователь (есть ли access-токен).
 */
export function isAuthenticated(): boolean {
  return !!tokenStorage.getAccess();
}
