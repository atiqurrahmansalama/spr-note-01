import React, { useState, useEffect, useMemo } from 'react';
import { fetchWithAuth } from '../../../../utils/authService';
import { useToast } from '../../../../context/ToastContext';
import { useUserTranslation } from '../hooks/useUserTranslation';
import {
  UsersIcon,
  UserIcon,
  KeyIcon,
  MailIcon,
  PhoneIcon,
  ShieldCheckIcon,
  SaveIcon,
  CheckIcon,
} from '../../../../components/ui/Icons';
import CustomInput from '../../../../components/ui/custom-input';
import { RoleSelect } from '../../../../components/selectors';
import { DrawerContainer, DrawerFooter } from '../../../../components/layout';
import { useFormAutoSave } from '../../../../hooks';
import {
  validateEmail,
  validateSmartPhone,
  normalizePhoneDigits,
} from '../../../../utils/inputValidators';
import { UserRecord, UserFormData } from '../types';

export interface UserDrawerFormProps {
  user?: UserRecord | null;
  mode?: 'add' | 'edit';
  onSaved?: () => void;
  onCancel?: () => void;
}

type ContactKind = 'empty' | 'email' | 'bd_phone' | 'intl_phone' | 'invalid';

interface ContactAnalysis {
  kind: ContactKind;
  valid: boolean;
  email: string;
  phone: string;
  errorKey: string | null;
  errorFallback: string;
}

function analyzeContactIdentifier(rawValue: string): ContactAnalysis {
  const trimmed = (rawValue || '').trim();
  if (!trimmed) {
    return {
      kind: 'empty',
      valid: false,
      email: '',
      phone: '',
      errorKey: 'toasts.validationError',
      errorFallback: 'Email address or phone number is required.',
    };
  }

  // If input contains '@' or letters, treat as email address
  if (trimmed.includes('@') || /[a-zA-Z]/.test(trimmed)) {
    const ok = validateEmail(trimmed);
    return {
      kind: ok ? 'email' : 'invalid',
      valid: ok,
      email: ok ? trimmed.toLowerCase() : '',
      phone: '',
      errorKey: ok ? null : null,
      errorFallback: ok ? '' : 'Enter a valid email address (e.g. name@taleemos.com).',
    };
  }

  // Otherwise treat as phone number with BD vs international rules
  const normalized = normalizePhoneDigits(trimmed);
  const check = validateSmartPhone(normalized);
  if (check.region === 'BD') {
    return {
      kind: 'bd_phone',
      valid: check.valid,
      email: '',
      phone: normalized,
      errorKey: null,
      errorFallback: check.valid
        ? ''
        : 'Enter a valid Bangladesh mobile number (e.g. 017XXXXXXXX or +88017XXXXXXXX).',
    };
  }

  return {
    kind: 'intl_phone',
    valid: check.valid,
    email: '',
    phone: normalized,
    errorKey: null,
    errorFallback: check.valid
      ? ''
      : 'Enter a valid international phone number (7–15 digits, optional + country code).',
  };
}

interface InternalFormState extends UserFormData {
  contact_identifier: string;
}

export const UserDrawerForm: React.FC<UserDrawerFormProps> = ({
  user = null,
  mode = 'add',
  onSaved,
  onCancel,
}) => {
  const { showToast } = useToast();
  const { t } = useUserTranslation();
  const isEditing = mode === 'edit' && Boolean(user);

  const initialData = useMemo<InternalFormState>(() => {
    if (isEditing && user) {
      const existingEmail = (user.email || '').trim();
      const rawPhone = (user.phone_number || '').trim();
      const isSyntheticPhone = rawPhone.toLowerCase().startsWith('user_');
      const existingPhone = isSyntheticPhone ? '' : rawPhone;
      const primaryIdentifier = existingEmail || existingPhone;

      return {
        first_name: user.first_name || '',
        last_name: user.last_name || '',
        email: existingEmail,
        phone_number: existingPhone,
        contact_identifier: primaryIdentifier,
        password: '',
        user_type: user.role?.code || user.role_info?.code || user.user_type || 'GUARDIAN',
        is_active: user.is_active !== false && !user.is_deactivated,
      };
    }
    return {
      first_name: '',
      last_name: '',
      email: '',
      phone_number: '',
      contact_identifier: '',
      password: '',
      user_type: 'GUARDIAN',
      is_active: true,
    };
  }, [user, isEditing]);

  const [formData, setFormData] = useState<InternalFormState>(initialData);
  const [selectedRoleMeta, setSelectedRoleMeta] = useState<{
    name?: string;
    code?: string;
    description?: string;
  } | null>(() => {
    if (isEditing && user) {
      const roleObj = user.role || user.role_info;
      if (roleObj) {
        return {
          name: roleObj.name,
          code: roleObj.code,
          description: roleObj.description,
        };
      }
    }
    return null;
  });
  const [submitting, setSubmitting] = useState<boolean>(false);

  const storageKey = `admin_user_form_${user?.id || 'new'}`;
  const { autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    storageKey,
    formData,
    setFormData,
  });

  useEffect(() => {
    setFormData(initialData);
  }, [initialData]);

  const contactInfo = useMemo(
    () => analyzeContactIdentifier(formData.contact_identifier),
    [formData.contact_identifier]
  );

  // If editing an account that had both email and phone, display the secondary one as preserved
  const preservedSecondary = useMemo(() => {
    if (!isEditing) return '';
    if (contactInfo.kind === 'email' && initialData.phone_number) {
      return initialData.phone_number;
    }
    if (
      (contactInfo.kind === 'bd_phone' || contactInfo.kind === 'intl_phone') &&
      initialData.email
    ) {
      return initialData.email;
    }
    return '';
  }, [isEditing, contactInfo.kind, initialData.email, initialData.phone_number]);

  const isDirty = useMemo(() => {
    if (!initialData) return false;
    if (!isEditing) {
      return Boolean(
        formData.first_name ||
          formData.last_name ||
          formData.contact_identifier ||
          formData.password
      );
    }
    return (
      formData.first_name !== initialData.first_name ||
      formData.last_name !== initialData.last_name ||
      formData.contact_identifier !== initialData.contact_identifier ||
      formData.user_type !== initialData.user_type ||
      formData.is_active !== initialData.is_active ||
      Boolean(formData.password)
    );
  }, [formData, initialData, isEditing]);

  const isValid = useMemo(() => {
    if (!contactInfo.valid) return false;
    if (!formData.user_type) return false;
    if (!isEditing && (!formData.password || formData.password.length < 8)) return false;
    return true;
  }, [contactInfo.valid, formData.user_type, formData.password, isEditing]);

  const contactIcon = useMemo(() => {
    if (contactInfo.kind === 'email') return MailIcon;
    if (contactInfo.kind === 'bd_phone' || contactInfo.kind === 'intl_phone') return PhoneIcon;
    return UserIcon;
  }, [contactInfo.kind]);

  const contactBadge = useMemo(() => {
    if (contactInfo.kind === 'email') {
      return t('fields.detectedEmail', 'Email');
    }
    if (contactInfo.kind === 'bd_phone') {
      return t('fields.detectedBdPhone', 'BD Mobile');
    }
    if (contactInfo.kind === 'intl_phone') {
      return t('fields.detectedIntlPhone', 'International');
    }
    return undefined;
  }, [contactInfo.kind, t]);

  const extractApiError = (errData: any, fallback: string): string => {
    if (!errData) return fallback;
    if (typeof errData === 'string') return errData;
    if (typeof errData.error === 'string' && errData.error) return errData.error;
    if (typeof errData.detail === 'string' && errData.detail) return errData.detail;
    if (typeof errData.message === 'string' && errData.message) return errData.message;
    if (typeof errData === 'object') {
      const joined = Object.entries(errData)
        .map(([k, v]) => {
          const text = Array.isArray(v) ? v.join(' ') : String(v);
          return k === 'non_field_errors' ? text : `${k}: ${text}`;
        })
        .filter(Boolean)
        .join(' | ');
      if (joined) return joined;
    }
    return fallback;
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();

    if (!contactInfo.valid) {
      showToast(
        contactInfo.errorKey
          ? t(contactInfo.errorKey, contactInfo.errorFallback)
          : contactInfo.errorFallback,
        'error'
      );
      return;
    }
    if (!isEditing && (!formData.password || formData.password.length < 8)) {
      showToast(
        t('toasts.passwordMinLength', 'Password must be at least 8 characters long.'),
        'error'
      );
      return;
    }

    setSubmitting(true);
    try {
      const fullName = `${formData.first_name || ''} ${formData.last_name || ''}`.trim();
      const payload: Record<string, any> = {
        name: fullName,
        first_name: (formData.first_name || '').trim(),
        last_name: (formData.last_name || '').trim(),
        user_type: formData.user_type,
        is_active: formData.is_active,
      };

      if (contactInfo.kind === 'email') {
        payload.email = contactInfo.email;
        if (isEditing && initialData.phone_number) {
          payload.phone_number = initialData.phone_number;
        }
      } else {
        payload.phone_number = contactInfo.phone;
        if (isEditing && initialData.email) {
          payload.email = initialData.email;
        }
      }

      if (!isEditing && formData.password) {
        payload.password = formData.password;
      }

      const endpoints = isEditing
        ? [`/api/v1/users/${user?.id}/`, `/api/users/${user?.id}/`]
        : ['/api/v1/users/', '/api/users/'];

      let lastError: Error | null = null;
      let success = false;

      for (const endpoint of endpoints) {
        const res = await fetchWithAuth(endpoint, {
          method: isEditing ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          success = true;
          break;
        }

        // Only try alternate route alias on 404; surface real 4xx/5xx messages immediately
        if (res.status === 404) {
          lastError = new Error('User endpoint was not found.');
          continue;
        }

        const errData = await res.json().catch(() => null);
        throw new Error(
          extractApiError(
            errData,
            res.status >= 500
              ? 'Server error while saving user account. Please try again.'
              : 'Request validation failed.'
          )
        );
      }

      if (success) {
        clearDraft();
        showToast(
          isEditing
            ? t('toasts.userUpdated', 'User account updated successfully!')
            : t('toasts.userCreated', 'User account created successfully!'),
          'success'
        );
        onSaved?.();
      } else {
        throw lastError || new Error('Failed to save user account.');
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to save user account.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleIdentifierChange = (val: string) => {
    setFormData((prev) => ({
      ...prev,
      contact_identifier: val,
      email: val.includes('@') || /[a-zA-Z]/.test(val) ? val : isEditing ? prev.email : '',
      phone_number:
        !val.includes('@') && !/[a-zA-Z]/.test(val)
          ? val
          : isEditing
          ? prev.phone_number
          : '',
    }));
  };

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form onSubmit={handleSubmit} className="space-y-6 pt-2 text-start">
        {/* Section 1: Personal Information (Borderless Header) */}
        <div className="space-y-3.5">
          <div className="flex items-center gap-2 pb-1">
            <span className="w-7 h-7 rounded-xl theme-bg-accent-soft flex items-center justify-center shrink-0">
              <UserIcon className="w-4 h-4 theme-accent" />
            </span>
            <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('drawers.personalInfoSection', 'Personal Information')}
            </h3>
          </div>

          <div className="@container">
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <CustomInput
                label={t('fields.firstName', 'First Name')}
                placeholder={t('fields.firstNamePlaceholder', 'e.g. Abdullah')}
                value={formData.first_name}
                onChange={(val) => setFormData((prev) => ({ ...prev, first_name: val }))}
                autoComplete="given-name"
              />
              <CustomInput
                label={t('fields.lastName', 'Last Name')}
                placeholder={t('fields.lastNamePlaceholder', 'e.g. Rahman')}
                value={formData.last_name}
                onChange={(val) => setFormData((prev) => ({ ...prev, last_name: val }))}
                autoComplete="family-name"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Unified Contact & Authentication */}
        <div className="space-y-3.5">
          <div className="flex items-center gap-2 pb-1">
            <span className="w-7 h-7 rounded-xl theme-bg-accent-soft flex items-center justify-center shrink-0">
              <ShieldCheckIcon className="w-4 h-4 theme-accent" />
            </span>
            <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('drawers.contactAuthSection', 'Contact & Credentials')}
            </h3>
          </div>

          <div className="@container space-y-3.5">
            <CustomInput
              label={t('fields.contactIdentifier', 'Email or Phone Number')}
              type="text"
              placeholder={t(
                'fields.contactIdentifierPlaceholder',
                'name@taleemos.com or 017XXXXXXXX / +1...'
              )}
              icon={contactIcon}
              badge={contactBadge}
              value={formData.contact_identifier}
              onChange={handleIdentifierChange}
              required={true}
              autoComplete="username"
              validate={(val: string) => {
                const res = analyzeContactIdentifier(val);
                return res.valid ? true : res.errorFallback;
              }}
              helperText={
                preservedSecondary
                  ? t(
                      'fields.secondaryContactPreserved',
                      `Existing linked contact preserved: ${preservedSecondary}`,
                      { value: preservedSecondary }
                    )
                  : undefined
              }
            />
            <p className="hidden @[480px]:block text-[11px] theme-text-secondary -mt-2 leading-relaxed">
              {t(
                'fields.contactIdentifierHint',
                'Enter either an email address or a phone number. BD numbers (+880 / 01) follow BD validation rules.'
              )}
            </p>

            {!isEditing && (
              <div className="space-y-1.5">
                <CustomInput
                  label={t('fields.password', 'Initial Password')}
                  type="password"
                  placeholder={t('fields.passwordPlaceholder', 'Minimum 8 characters')}
                  icon={KeyIcon}
                  value={formData.password}
                  onChange={(val) => setFormData((prev) => ({ ...prev, password: val }))}
                  required={true}
                  minLength={8}
                  autoComplete="new-password"
                />
                <p className="hidden @[480px]:block text-[11px] theme-text-secondary leading-relaxed">
                  {t(
                    'fields.passwordHint',
                    'Use at least 8 characters with letters and numbers.'
                  )}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Section 3: Account Role & Access Status (Borderless Soft-Surface Cards) */}
        <div className="space-y-3.5">
          <div className="flex items-center gap-2 pb-1">
            <span className="w-7 h-7 rounded-xl theme-bg-accent-soft flex items-center justify-center shrink-0">
              <UsersIcon className="w-4 h-4 theme-accent" />
            </span>
            <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('drawers.roleSection', 'Role Assignment')}
            </h3>
          </div>

          <div className="@container space-y-3">
            <RoleSelect
              label={t('fields.accountRole', 'Account Role')}
              value={formData.user_type}
              onChange={(val: string, roleObj?: any) => {
                setFormData((prev) => ({ ...prev, user_type: val }));
                if (roleObj) {
                  setSelectedRoleMeta({
                    name: roleObj.name,
                    code: roleObj.code,
                    description: roleObj.description,
                  });
                }
              }}
              onRolesLoaded={(roles: any[]) => {
                const matched = roles.find(
                  (r) => String(r?.code || '').toUpperCase() === String(formData.user_type || '').toUpperCase()
                );
                if (matched) {
                  setSelectedRoleMeta({
                    name: matched.name,
                    code: matched.code,
                    description: matched.description,
                  });
                }
              }}
              valueKey="code"
              allowAll={false}
              searchable={true}
              showBadge={true}
              required={true}
              placeholder={t('fields.selectRolePlaceholder', 'Select Role...')}
            />

            {/* Selected Role Summary Card (Borderless Soft Surface) */}
            {selectedRoleMeta?.name && (
              <div className="p-3.5 rounded-2xl theme-bg-surface border-0 ring-0 shadow-xs flex items-start gap-3">
                <span className="w-8 h-8 rounded-xl theme-bg-accent-soft flex items-center justify-center shrink-0">
                  <ShieldCheckIcon className="w-4 h-4 theme-accent" />
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold theme-text-primary">
                      {selectedRoleMeta.name}
                    </span>
                    {selectedRoleMeta.code && (
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md theme-bg-app theme-text-secondary border-0">
                        {selectedRoleMeta.code}
                      </span>
                    )}
                  </div>
                  <p className="hidden @[480px]:block text-[11px] theme-text-secondary leading-relaxed">
                    {selectedRoleMeta.description ||
                      t(
                        'fields.rolePreviewFallback',
                        'Access permissions are governed by this role inside Feature & Module Control.'
                      )}
                  </p>
                </div>
              </div>
            )}

            {/* Borderless Active Account Status Card (Check Icon Badge Indicator per Rule 14) */}
            <button
              type="button"
              role="switch"
              aria-checked={formData.is_active}
              onClick={() =>
                setFormData((prev) => ({ ...prev, is_active: !prev.is_active }))
              }
              className={`w-full text-start p-3.5 rounded-2xl border-0 ring-0 transition-all duration-150 flex items-center justify-between gap-3 cursor-pointer ${
                formData.is_active
                  ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
                  : 'theme-bg-surface hover:theme-bg-elevated/40'
              }`}
            >
              <div className="min-w-0 space-y-0.5">
                <span className="text-xs font-bold theme-text-primary block">
                  {t('fields.activeStatusLabel', 'Active Account Status')}
                </span>
                <p className="hidden @[480px]:block text-[11px] theme-text-secondary leading-relaxed">
                  {t(
                    'fields.activeStatusDesc',
                    'When active, the user can authenticate and access permissions assigned to their role.'
                  )}
                </p>
              </div>
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-all border-0 ${
                  formData.is_active
                    ? 'theme-bg-accent theme-accent-text shadow-xs'
                    : 'theme-bg-app'
                }`}
              >
                {formData.is_active && <CheckIcon className="w-3 h-3" />}
              </span>
            </button>
          </div>
        </div>

        {/* Action Footer */}
        <DrawerFooter
          onCancel={onCancel}
          isSubmitting={submitting}
          isDisabled={!isDirty || !isValid}
          saveLabel={isEditing ? t('editProfile', 'Update User') : t('addUser', 'Create User')}
          saveIcon={SaveIcon}
          autoSaveStatus={autoSaveStatus}
          lastSavedAt={lastSavedAt}
        />
      </form>
    </DrawerContainer>
  );
};

export default UserDrawerForm;
