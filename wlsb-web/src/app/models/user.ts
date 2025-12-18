export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  is_active: boolean;
  balance?: number;
}
