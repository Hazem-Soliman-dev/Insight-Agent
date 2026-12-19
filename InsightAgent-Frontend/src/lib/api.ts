import axios from 'axios';
import type {
  Project,
  UploadResult,
  QueryResult,
  QueryHistoryItem,
  PersistedQueryMessage,
  UsageData,
} from '@/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

const api = axios.create({
  baseURL: `${API_URL}/api`,
  headers: {
    'Content-Type': 'application/json',
  },
});

type TokenGetter = () => Promise<string | null>;

let authTokenGetter: TokenGetter | null = null;

/**
 * Register Clerk's async getToken() callback so every API request sends a fresh JWT.
 */
export function setAuthTokenGetter(getter: TokenGetter | null) {
  authTokenGetter = getter;
}

async function resolveAuthToken(): Promise<string | null> {
  if (authTokenGetter) {
    try {
      const token = await authTokenGetter();
      if (token) return token;
    } catch {
      // Fall through to window.Clerk fallback if hook is momentarily unavailable
    }
  }

  if (typeof window !== 'undefined') {
    const clerkGlobal = (
      window as unknown as {
        Clerk?: { session?: { getToken?: () => Promise<string | null> } };
      }
    ).Clerk;
    if (clerkGlobal?.session?.getToken) {
      try {
        return await clerkGlobal.session.getToken();
      } catch {
        return null;
      }
    }
  }

  return null;
}

// Request interceptor to attach a fresh Clerk Bearer JWT
api.interceptors.request.use(
  async (config) => {
    if (typeof window !== 'undefined') {
      const token = await resolveAuthToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Response interceptor for structured error logging
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;

    if (status === 402) {
      const message =
        error.response.data?.message ||
        'Subscription limit reached. Please upgrade your plan.';
      console.error('Subscription limit:', message);
      return Promise.reject(error);
    }

    if (status === 403) {
      const rawMsg = error.response?.data?.message;
      const msgText =
        typeof rawMsg === 'string'
          ? rawMsg
          : Array.isArray(rawMsg)
            ? String(rawMsg[0])
            : '';
      if (msgText.toLowerCase().includes('credit')) {
        console.warn('Out of credits:', msgText);
        return Promise.reject(error);
      }
    }

    if (status === 413) {
      const message =
        error.response.data?.message ||
        'File size exceeds your plan limit. Please upgrade or use a smaller file.';
      console.error('File size limit:', message);
      return Promise.reject(error);
    }

    if (status === 401) {
      console.warn('API returned 401 Unauthorized:', error.config?.url);
    }

    console.error('API Error Details:', {
      url: error.config?.url,
      method: error.config?.method,
      status,
      data: error.response?.data,
      message: error.message,
    });

    return Promise.reject(error);
  },
);

// Projects API
export const projectsApi = {
  create: async (name: string): Promise<Project> => {
    const { data } = await api.post('/projects', { name });
    return data;
  },

  getAll: async (): Promise<Project[]> => {
    const { data } = await api.get('/projects');
    return data;
  },

  getOne: async (id: string): Promise<Project> => {
    const { data } = await api.get(`/projects/${id}`);
    return data;
  },

  update: async (id: string, name: string): Promise<Project> => {
    const { data } = await api.patch(`/projects/${id}`, { name });
    return data;
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/projects/${id}`);
  },

  getMessages: async (projectId: string): Promise<PersistedQueryMessage[]> => {
    const { data } = await api.get(`/projects/${projectId}/messages`);
    return data;
  },

  clearMessages: async (projectId: string): Promise<void> => {
    await api.delete(`/projects/${projectId}/messages`);
  },
};

// Upload API
export const uploadApi = {
  uploadFile: async (projectId: string, file: File): Promise<UploadResult> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('projectId', projectId);

    const { data } = await api.post('/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return data.data;
  },

  deleteTable: async (projectId: string, tableName: string): Promise<void> => {
    await api.delete(`/upload/${projectId}/${tableName}`);
  },
};

// Agent API
export const agentApi = {
  query: async (
    projectId: string,
    question: string,
    history?: QueryHistoryItem[],
  ): Promise<QueryResult> => {
    const payload: {
      projectId: string;
      question: string;
      history?: QueryHistoryItem[];
    } = { projectId, question };

    if (history && history.length > 0) {
      payload.history = history;
    }

    const { data } = await api.post('/agent/query', payload);
    return data.data;
  },

  previewTable: async (
    projectId: string,
    tableName: string,
    limit = 10,
  ): Promise<Record<string, unknown>[]> => {
    const { data } = await api.get(
      `/agent/preview/${projectId}/${tableName}?limit=${limit}`,
    );
    return data.data;
  },
};

// Subscription API
export interface CreditPlan {
  id: string;
  name: string;
  credits: number;
  price: number;
  description: string;
}

export const subscriptionApi = {
  getUsage: async (): Promise<UsageData> => {
    const { data } = await api.get('/subscription/usage');
    return data;
  },

  getPlans: async (): Promise<CreditPlan[]> => {
    const { data } = await api.get('/subscription/plans');
    return data;
  },

  createCheckout: async (
    planId: string,
    returnPath?: string,
  ): Promise<{ url: string | null }> => {
    const { data } = await api.post('/subscription/checkout', {
      planId,
      ...(returnPath ? { returnPath } : {}),
    });
    return data;
  },
};

export default api;
