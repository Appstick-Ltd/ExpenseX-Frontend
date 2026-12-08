/**
 * Superadmin Portal API Service
 * Interacts with ExpenseX Backend Swagger endpoints
 */

import { getApiBaseUrl, setApiBaseUrl } from '../../services/api';

export { getApiBaseUrl, setApiBaseUrl };

const TOKEN_KEY = 'expensex_superadmin_token';
const USER_KEY = 'expensex_superadmin_user';

export function getAdminToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAdminToken(token: string, user?: any): void {
  if (typeof window === 'undefined') return;
  try {
    const cleanToken = token.trim().replace(/^Bearer\s+/i, '').replace(/^"+|"+$/g, '');
    window.localStorage.setItem(TOKEN_KEY, cleanToken);
    if (user) {
      window.localStorage.setItem(USER_KEY, JSON.stringify(user));
    }
  } catch (e) {
    console.error('Failed to persist admin token', e);
  }
}

export function getAuthorizationHeader(): string | null {
  const token = getAdminToken();
  if (!token) return null;
  const cleanToken = token.trim().replace(/^Bearer\s+/i, '').replace(/^"+|"+$/g, '');
  return `Bearer ${cleanToken}`;
}

export function getStoredAdminUser(): any | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearAdminSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(USER_KEY);
  } catch (e) {
    console.error('Failed to clear admin session', e);
  }
}

/**
 * Authorized HTTP request wrapper
 * Automatically injects `Authorization: Bearer <accessToken>` into every request header
 */
async function adminFetch<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const rawToken = getAdminToken();
  const headers: Record<string, string> = {
    'Accept': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };

  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  // Inject Bearer Authorization header if admin is authenticated
  if (rawToken) {
    const cleanToken = rawToken.trim().replace(/^Bearer\s+/i, '').replace(/^"+|"+$/g, '');
    headers['Authorization'] = `Bearer ${cleanToken}`;
  }

  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      signal: options.signal || controller.signal,
    });
  } catch (err: any) {
    if (err.name === 'AbortError') {
      throw new Error(`Connection to ${baseUrl} timed out. Please check your network.`);
    }
    throw new Error(
      `Cannot reach server at ${baseUrl}. (Server returned 502 Bad Gateway / Connection Refused).`
    );
  } finally {
    clearTimeout(timeoutId);
  }

  let data: any = null;
  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    data = await response.json().catch(() => null);
  } else {
    const text = await response.text().catch(() => '');
    data = text ? { message: text } : null;
  }

  if (!response.ok) {
    const errMsg =
      data?.errorMessage ||
      data?.message ||
      data?.error ||
      `HTTP ${response.status}: ${response.statusText}`;

    // Only clear admin session if token is genuinely invalid or expired on profile check
    // Feature endpoints returning permission errors (401/403) MUST NOT wipe the admin login session
    if (
      response.status === 401 &&
      (endpoint.includes('/users/profile') ||
        errMsg.toLowerCase().includes('jwt expired') ||
        errMsg.toLowerCase().includes('invalid token'))
    ) {
      clearAdminSession();
    }

    throw new Error(errMsg);
  }

  return data as T;
}

/* ==========================================================================
   AUTHENTICATION ENDPOINTS
   ========================================================================== */

export interface LoginResponse {
  statusCode?: number;
  success?: boolean;
  message?: string;
  data?: {
    accessToken?: string;
    access_token?: string;
    token?: string;
    refreshToken?: string;
    user?: {
      _id?: string;
      id?: string;
      name?: string;
      email?: string;
      role?: string;
      [key: string]: any;
    };
    [key: string]: any;
  };
  [key: string]: any;
}

export async function adminLogin(identifier: string, password: string): Promise<LoginResponse> {
  const res = await adminFetch<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      identifier: identifier.trim(),
      password,
    }),
  });

  // Extract access token from response variations according to Swagger documentation:
  // e.g. res?.data?.accessToken, res?.data?.token, res?.accessToken
  const token =
    res?.data?.accessToken ||
    res?.data?.access_token ||
    res?.data?.token ||
    res?.accessToken ||
    res?.access_token ||
    res?.token ||
    (res as any)?.data?.jwt ||
    (res as any)?.jwt;

  const user = res?.data?.user || res?.data || (res as any)?.user;

  if (!token) {
    throw new Error(
      res?.errorMessage ||
      res?.message ||
      'Authentication succeeded but no access token was returned.'
    );
  }

  setAdminToken(token, user);

  return res;
}

export async function adminLogout(): Promise<void> {
  try {
    await adminFetch('/auth/logout', { method: 'PATCH' });
  } catch (e) {
    console.warn('Logout notification to server failed:', e);
  } finally {
    clearAdminSession();
  }
}

export async function getAdminProfile(): Promise<any> {
  return adminFetch('/users/profile', { method: 'GET' });
}

/* ==========================================================================
   BETA USERS (EARLY BIRD REGISTRATIONS)
   ========================================================================== */

export interface BetaUser {
  _id: string;
  name: string;
  email: string;
  referral_code?: string;
  target_platform: 'ios' | 'android' | 'both';
  address?: string;
  like_features?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface BetaUsersListResponse {
  statusCode?: number;
  success?: boolean;
  message?: string;
  data?: {
    data?: BetaUser[];
    meta?: {
      page?: number;
      limit?: number;
      total?: number;
      totalPage?: number;
    };
    [key: string]: any;
  } | BetaUser[];
  [key: string]: any;
}

export async function getBetaUsers(params: {
  search?: string;
  page?: number;
  limit?: number;
  _id?: string;
} = {}): Promise<BetaUsersListResponse> {
  const q = new URLSearchParams();
  if (params.search) q.set('search', params.search);
  if (params.page) q.set('page', params.page.toString());
  if (params.limit) q.set('limit', params.limit.toString());
  if (params._id) q.set('_id', params._id);

  const qs = q.toString();
  return adminFetch(`/users/bata-user${qs ? `?${qs}` : ''}`, { method: 'GET' });
}

export async function createBetaUser(payload: {
  name: string;
  email: string;
  target_platform: 'ios' | 'android' | 'both';
  referral_code?: string;
  address?: string;
  like_features?: string[];
}): Promise<any> {
  return adminFetch('/users/bata-user', {
    method: 'POST',
    body: JSON.stringify({
      name: payload.name.trim(),
      email: payload.email.trim().toLowerCase(),
      target_platform: payload.target_platform,
      referral_code: payload.referral_code?.trim() || undefined,
      address: payload.address?.trim() || undefined,
      like_features: payload.like_features || ['Expense tracking', 'Budgeting'],
    }),
  });
}

export async function updateBetaUser(
  id: string,
  payload: {
    name?: string;
    email?: string;
    target_platform?: 'ios' | 'android' | 'both';
    referral_code?: string;
    address?: string;
    like_features?: string[];
  }
): Promise<any> {
  try {
    return await adminFetch(`/users/bata-user/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  } catch (err: any) {
    if (err?.message?.includes('404') || err?.message?.includes('Cannot PATCH') || err?.message?.includes('405')) {
      return await adminFetch(`/users/bata-user/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    }
    throw err;
  }
}

export async function deleteBetaUser(id: string): Promise<any> {
  return adminFetch(`/users/bata-user/${id}`, { method: 'DELETE' });
}

/**
 * Universal safe response list extractor that handles varied backend JSON envelopes:
 * - { data: { result: [...], meta: {...} } }
 * - { data: { data: [...], meta: {...} } }
 * - { data: [...] }
 * - { result: [...] }
 * - [...]
 */
export function extractListFromResponse<T = any>(res: any): {
  items: T[];
  total: number;
  totalPages?: number;
  page?: number;
  limit?: number;
  meta?: any;
} {
  if (!res) return { items: [], total: 0 };
  if (Array.isArray(res)) return { items: res, total: res.length };

  const d = res.data !== undefined ? res.data : res;
  const meta = d?.meta || res.meta || {};

  // 1. Mongoose Paginate V2: { docs: [...], totalDocs: 11, totalPages: 2, page: 1, limit: 10 }
  if (Array.isArray(d?.docs)) {
    const total = d.totalDocs ?? d.total ?? d.docs.length;
    return {
      items: d.docs,
      total,
      totalPages: d.totalPages ?? Math.ceil(total / (d.limit || 10)),
      page: d.page ?? 1,
      limit: d.limit ?? 10,
      meta: d,
    };
  }

  // 2. Direct Array: { data: [...] }
  if (Array.isArray(d)) {
    return { items: d, total: meta?.total ?? d.length, meta };
  }

  // 3. Nested Result: { data: { result: [...] } }
  if (Array.isArray(d?.result)) {
    return { items: d.result, total: meta?.total ?? d.total ?? d.result.length, meta };
  }

  // 4. Nested Data: { data: { data: [...] } }
  if (Array.isArray(d?.data)) {
    return { items: d.data, total: meta?.total ?? d.total ?? d.data.length, meta };
  }

  // 5. Top-level docs / result: { docs: [...] } or { result: [...] }
  if (Array.isArray(res.docs)) {
    const total = res.totalDocs ?? res.total ?? res.docs.length;
    return { items: res.docs, total, totalPages: res.totalPages, page: res.page, limit: res.limit, meta: res };
  }
  if (Array.isArray(res.result)) {
    return { items: res.result, total: meta?.total ?? res.result.length, meta };
  }

  // 6. Generic check on any object array properties
  if (d && typeof d === 'object') {
    for (const key of ['docs', 'result', 'data', 'items', 'users', 'categories', 'plans', 'history', 'list', 'bataUsers', 'betaUsers']) {
      if (Array.isArray((d as any)[key])) {
        const arr = (d as any)[key];
        const total = d.totalDocs ?? d.total ?? meta?.total ?? arr.length;
        return { items: arr, total, totalPages: d.totalPages, page: d.page, limit: d.limit, meta: d };
      }
    }
  }

  return { items: [], total: 0 };
}

/* ==========================================================================
   USER MANAGEMENT
   ========================================================================== */

export interface UserItem {
  _id: string;
  name: string;
  email: string;
  role?: string;
  phoneNumber?: string;
  isActive?: boolean;
  createdAt?: string;
  [key: string]: any;
}

export async function getUsers(params: {
  search?: string;
  role?: string;
  page?: number;
  limit?: number;
} = {}): Promise<any> {
  const q = new URLSearchParams();
  if (params.search) q.set('search', params.search);
  if (params.role) q.set('role', params.role);
  if (params.page) q.set('page', params.page.toString());
  if (params.limit) q.set('limit', params.limit.toString());

  const qs = q.toString();
  return adminFetch(`/users${qs ? `?${qs}` : ''}`, { method: 'GET' });
}

export async function createUser(payload: {
  name: string;
  email: string;
  password?: string;
  phoneNumber?: string;
  role?: string;
}): Promise<any> {
  try {
    return await adminFetch('/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err: any) {
    if (err?.message?.includes('404') || err?.message?.includes('Cannot POST')) {
      return await adminFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    throw err;
  }
}

export async function updateUser(
  id: string,
  payload: Partial<UserItem>
): Promise<any> {
  try {
    return await adminFetch(`/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  } catch (err: any) {
    if (err?.message?.includes('404') || err?.message?.includes('Cannot PATCH') || err?.message?.includes('405')) {
      return await adminFetch(`/users/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    }
    throw err;
  }
}

export async function deleteUser(id: string): Promise<any> {
  return adminFetch(`/users/${id}`, { method: 'DELETE' });
}

/* ==========================================================================
   DASHBOARD ANALYTICS
   ========================================================================== */

export async function getDashboardData(month?: string): Promise<any> {
  const q = month ? `?month=${encodeURIComponent(month.toLowerCase())}` : '';
  return adminFetch(`/dashboards${q}`, { method: 'GET' });
}

export async function getAdminOverview(period?: string): Promise<any> {
  const q = period ? `?period=${encodeURIComponent(period)}` : '';
  return adminFetch(`/dashboards/admin/overview${q}`, { method: 'GET' });
}

/* ==========================================================================
   CATEGORIES
   ========================================================================== */

export interface CategoryItem {
  _id: string;
  name: {
    en: string;
    bn?: string;
    [lang: string]: string | undefined;
  } | string;
  type?: 'expense' | 'income' | 'both';
  user?: string | null;
  description?: {
    en?: string;
    bn?: string;
    [lang: string]: string | undefined;
  };
  image?: string;
  createdAt?: string;
}

export async function getCategories(params?: {
  type?: string;
  scope?: string;
  pagination?: boolean;
}): Promise<any> {
  const q = new URLSearchParams();
  if (params?.type && params.type !== 'all') q.set('type', params.type);
  if (params?.scope && params.scope !== 'all') q.set('scope', params.scope);
  if (params?.pagination !== undefined) q.set('pagination', String(params.pagination));
  const query = q.toString() ? `?${q.toString()}` : '';
  return adminFetch(`/categories${query}`, { method: 'GET' });
}

export async function createCategory(payload: {
  name: { en: string; bn?: string } | string;
  type?: 'expense' | 'income' | 'both';
  description?: { en?: string; bn?: string };
  image?: string;
}): Promise<any> {
  return adminFetch('/categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCategory(payload: {
  _id: string;
  name?: { en?: string; bn?: string } | string;
  type?: 'expense' | 'income' | 'both';
  description?: { en?: string; bn?: string };
  image?: string;
}): Promise<any> {
  return adminFetch('/categories', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteCategory(id: string): Promise<any> {
  return adminFetch(`/categories/${id}`, { method: 'DELETE' });
}

/* ==========================================================================
   SUBSCRIPTIONS
   ========================================================================== */

export interface SubscriptionFacility {
  en: string;
  bn?: string;
  [key: string]: any;
}

export interface SubscriptionPlanItem {
  _id: string;
  name: {
    en: string;
    bn?: string;
    [key: string]: any;
  } | string;
  amount: number;
  dayValue: number;
  coin?: number;
  facilities?: (string | SubscriptionFacility)[];
  isPopular?: boolean;
  status?: boolean;
  currency?: string;
  createdAt?: string;
  [key: string]: any;
}

export async function getSubscriptionPlans(): Promise<any> {
  return adminFetch('/subscriptions/plan', { method: 'GET' });
}

export async function createSubscriptionPlan(payload: {
  name: { en: string; bn?: string };
  amount: number;
  dayValue: number;
  coin?: number;
  facilities: (string | SubscriptionFacility)[];
  isPopular?: boolean;
  status?: boolean;
}): Promise<any> {
  // Format facilities to array of objects as strictly required by backend Zod validator
  const formattedFacilities = (payload.facilities || []).map((f) => {
    if (typeof f === 'string') {
      return { en: f.trim(), bn: '' };
    }
    return f;
  });

  return adminFetch('/subscriptions/plan', {
    method: 'POST',
    body: JSON.stringify({
      name: {
        en: payload.name.en.trim(),
        ...(payload.name.bn?.trim() ? { bn: payload.name.bn.trim() } : {}),
      },
      amount: Number(payload.amount),
      dayValue: Number(payload.dayValue),
      ...(payload.coin !== undefined && !isNaN(Number(payload.coin)) ? { coin: Number(payload.coin) } : {}),
      facilities: formattedFacilities,
      isPopular: payload.isPopular ?? false,
      status: payload.status ?? true,
    }),
  });
}

export async function updateSubscriptionPlan(
  id: string,
  payload: {
    name?: { en?: string; bn?: string };
    amount?: number;
    dayValue?: number;
    coin?: number;
    facilities?: (string | SubscriptionFacility)[];
    isPopular?: boolean;
    status?: boolean;
  }
): Promise<any> {
  const formattedFacilities = payload.facilities
    ? payload.facilities.map((f) => {
      if (typeof f === 'string') {
        return { en: f.trim(), bn: '' };
      }
      return f;
    })
    : undefined;

  const body: Record<string, any> = {
    _id: id,
  };

  if (payload.name) {
    body.name = {
      en: payload.name.en?.trim() || '',
      ...(payload.name.bn?.trim() ? { bn: payload.name.bn.trim() } : {}),
    };
  }
  if (payload.amount !== undefined) body.amount = Number(payload.amount);
  if (payload.dayValue !== undefined) body.dayValue = Number(payload.dayValue);
  if (payload.coin !== undefined && !isNaN(Number(payload.coin))) body.coin = Number(payload.coin);
  if (formattedFacilities !== undefined) body.facilities = formattedFacilities;
  if (payload.isPopular !== undefined) body.isPopular = payload.isPopular;
  if (payload.status !== undefined) body.status = payload.status;

  // Swagger defines: PATCH /subscriptions/plan with _id in JSON body
  try {
    return await adminFetch('/subscriptions/plan', {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  } catch (err: any) {
    if (err?.message?.includes('404') || err?.message?.includes('API not found')) {
      return await adminFetch(`/subscriptions/plan/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
    }
    throw err;
  }
}

export async function deleteSubscriptionPlan(id: string): Promise<any> {
  // Swagger documentation specifies: DELETE /subscriptions/public/{id} (Admin Only)
  try {
    return await adminFetch(`/subscriptions/public/${id}`, { method: 'DELETE' });
  } catch (err: any) {
    if (err?.message?.includes('404') || err?.message?.includes('API not found')) {
      return await adminFetch(`/subscriptions/plan/${id}`, { method: 'DELETE' });
    }
    throw err;
  }
}

export async function getSubscriptionHistory(params?: any): Promise<any> {
  try {
    const q = new URLSearchParams();
    if (params?.searchTerm) q.set('searchTerm', params.searchTerm);
    if (params?.search) q.set('search', params.search);
    if (params?.page) q.set('page', params.page.toString());
    if (params?.limit) q.set('limit', params.limit.toString());
    const query = q.toString() ? `?${q.toString()}` : '';
    return await adminFetch(`/google-play/subscription/history${query}`, { method: 'GET' });
  } catch {
    return { success: true, data: [] };
  }
}

export async function getCreditPurchaseHistory(params?: any): Promise<any> {
  try {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', params.page.toString());
    if (params?.limit) q.set('limit', params.limit.toString());
    const query = q.toString() ? `?${q.toString()}` : '';
    return await adminFetch(`/google-play/credits/history${query}`, { method: 'GET' });
  } catch {
    return { success: true, data: [] };
  }
}

/* ==========================================================================
   SETTINGS & CURRENCY
   ========================================================================== */

export async function getSettings(): Promise<any> {
  return adminFetch('/settings', { method: 'GET' });
}

export async function updateSystemSettings(payload: any): Promise<any> {
  return adminFetch('/settings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function getCurrencyRates(page = 1, limit = 50): Promise<any> {
  return adminFetch(`/settings/currency-rate?page=${page}&limit=${limit}`, { method: 'GET' });
}

export async function createCurrencyRate(payload: { toCurrency: string; rate: number }): Promise<any> {
  return adminFetch('/settings/currency-rate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCurrencyRate(payload: { _id: string; fromCurrency?: string; toCurrency?: string; rate: number }): Promise<any> {
  return adminFetch('/settings/currency-rate', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function getLanguages(params?: { search?: string; page?: number; limit?: number }): Promise<any> {
  const query = new URLSearchParams();
  if (params?.search) query.append('search', params.search);
  if (params?.page) query.append('page', String(params.page));
  if (params?.limit) query.append('limit', String(params.limit));
  const qs = query.toString() ? `?${query.toString()}` : '';
  return adminFetch(`/settings/languages${qs}`, { method: 'GET' });
}

export async function createLanguage(payload: { name: string; code: string; rtl?: boolean; flag?: string }): Promise<any> {
  return adminFetch('/settings/languages', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateLanguage(payload: { _id: string;[key: string]: any }): Promise<any> {
  return adminFetch('/settings/languages', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteLanguage(id: string): Promise<any> {
  return adminFetch(`/settings/languages/${id}`, { method: 'DELETE' });
}


export interface PushNotificationPayload {
  title: string;
  message: string;
  image?: string;
  targetType: "all" | "single" | "country";
  userId?: string;
  email?: string;
  country?: string;
  data?: Record<string, any>;
}

export interface PushNotificationItem {
  _id: string;
  title: string;
  message: string;
  image?: string;
  targetType: "all" | "single" | "country";
  user?: string;
  country?: string;
  data?: Record<string, any>;
  status: "pending" | "processing" | "completed" | "failed";
  totalTargetUsers?: number;
  totalTokens?: number;
  successCount?: number;
  failedCount?: number;
  sender?: string;
  error?: string;
  targetUser?: {
    _id: string;
    name?: string;
    email?: string;
    phone?: string;
    image?: string;
    country?: string;
  };
  senderUser?: {
    _id: string;
    name?: string;
    email?: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface PushCountryItem {
  country: string;
  userCount: number;
  tokenCount: number;
}

export async function sendPushNotification(payload: PushNotificationPayload): Promise<any> {
  return adminFetch("/notifications/send-push", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getPushNotificationHistory(params?: {
  page?: number;
  limit?: number;
  search?: string;
  targetType?: string;
}): Promise<any> {
  const query = new URLSearchParams();
  if (params?.page) query.append("page", String(params.page));
  if (params?.limit) query.append("limit", String(params.limit));
  if (params?.search) query.append("search", params.search);
  if (params?.targetType) query.append("targetType", params.targetType);
  const qs = query.toString() ? `?${query.toString()}` : "";
  return adminFetch(`/notifications/push-notifications${qs}`, { method: "GET" });
}

export async function deletePushNotificationRecord(id: string): Promise<any> {
  return adminFetch(`/notifications/push-notifications/${id}`, { method: "DELETE" });
}

export async function getPushNotificationCountries(): Promise<any> {
  return adminFetch(`/notifications/countries`, { method: "GET" });
}

export async function uploadSingleImage(file: File): Promise<any> {
  const fd = new FormData();
  fd.append("image", file);
  return adminFetch("/files/single-image-upload", {
    method: "POST",
    body: fd,
  });
}
