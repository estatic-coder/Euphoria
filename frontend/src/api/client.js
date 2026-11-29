import axios from 'axios';
import { API_BASE } from './config';

const api = axios.create({
  baseURL: API_BASE,
  // Large playlist parsing can take several minutes.
  // Keep this unlimited so the UI waits for completion.
  timeout: 0,
});

export default api;
