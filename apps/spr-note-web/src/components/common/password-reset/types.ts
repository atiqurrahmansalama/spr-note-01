export interface PasswordResetTarget {
  id: string | number;
  name: string;
  code?: string;
  loginId?: string;
  email?: string | null;
  phone?: string | null;
  roleLabel?: string;
  endpoint: string;
}

export interface PasswordResetResult {
  success?: boolean;
  message?: string;
  user_id?: string | number;
  name: string;
  account_code: string;
  login_id: string;
  phone_number?: string;
  email?: string;
  new_password: string;
  role_label?: string;
}
