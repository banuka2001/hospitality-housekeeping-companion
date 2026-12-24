import axios from 'axios';

export const api = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:8080',
  timeout: 5000,
});

export async function checkHealth(signal: AbortSignal): Promise<boolean> {
  const response = await api.get<{ status?: string }>('/health', { signal });
  return response.status === 200 && response.data?.status === 'UP';
}
