const normalize = (url) => String(url || '').replace(/\/+$/, '');

export const API_URL = normalize(process.env.REACT_APP_API_URL || 'http://localhost:8000');
