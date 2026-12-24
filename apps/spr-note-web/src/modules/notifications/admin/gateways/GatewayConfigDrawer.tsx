import React, { useState, useEffect } from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import { SignalIcon, SettingsIcon } from '@/components/ui/Icons';
import { DrawerContainer, DrawerFooter } from '@/components/layout';
import { createGateway, updateGateway } from '../../services/notificationApi';
import { useToast } from '@/context/ToastContext';
import { useFormAutoSave } from '@/hooks';
import type { NotificationGateway, GatewayFormData, GatewayType, ProviderName } from '../../types';

export interface GatewayConfigDrawerProps {
  gateway?: NotificationGateway | null;
  onSaveSuccess?: () => void;
  onCancel?: () => void;
}

const GATEWAY_TYPE_OPTIONS = [
  { value: 'SMS', label: 'SMS Gateway Provider' },
  { value: 'WHATSAPP', label: 'WhatsApp Cloud API (Meta)' },
  { value: 'SMTP_EMAIL', label: 'SMTP Email Server' },
  { value: 'TELEGRAM', label: 'Telegram Bot / Channel' },
  { value: 'PUSH_FCM', label: 'Firebase Push Notification (FCM)' },
];

const PROVIDER_OPTIONS: Record<GatewayType, { value: ProviderName; label: string }[]> = {
  SMS: [
    { value: 'SSL_WIRELESS', label: 'SSL Wireless (Bangladesh)' },
    { value: 'GREENWEB', label: 'Greenweb SMS Gateway' },
    { value: 'TWILIO', label: 'Twilio Global SMS' },
    { value: 'BULK_SMS_BD', label: 'BulkSMS BD Provider' },
    { value: 'GENERIC_REST', label: 'Custom HTTP Webhook / REST' },
  ],
  WHATSAPP: [
    { value: 'WHATSAPP_META', label: 'Meta WhatsApp Business Cloud API' },
    { value: 'TWILIO', label: 'Twilio WhatsApp API' },
  ],
  SMTP_EMAIL: [
    { value: 'SMTP_CUSTOM', label: 'Standard SMTP Server (Gmail, AWS SES, Custom)' },
  ],
  TELEGRAM: [
    { value: 'TELEGRAM_BOT', label: 'Telegram Bot API (Official)' },
  ],
  PUSH_FCM: [
    { value: 'GENERIC_REST', label: 'Firebase Cloud Messaging (FCM v1)' },
  ],
};

export default function GatewayConfigDrawer({
  gateway,
  onSaveSuccess,
  onCancel,
}: GatewayConfigDrawerProps) {
  const { showToast } = useToast();

  const [formData, setFormData] = useState<GatewayFormData>({
    gateway_type: gateway?.gateway_type || 'SMS',
    provider_name: gateway?.provider_name || 'SSL_WIRELESS',
    api_key: gateway?.api_key || '',
    api_secret_or_token: gateway?.api_secret_or_token || '',
    sender_id_or_phone: gateway?.sender_id_or_phone || '',
    api_url: gateway?.api_url || '',
    port: gateway?.port || 587,
    use_tls_ssl: gateway?.use_tls_ssl ?? true,
    is_active: gateway?.is_active ?? true,
    extra_headers_or_params: gateway?.extra_headers_or_params || {},
  });

  const [saving, setSaving] = useState<boolean>(false);

  const storageKey = `notification_gateway_form_${gateway?.id || 'new'}`;
  const { status: autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    storageKey,
    formData,
    setFormData,
    enabled: true,
  });

  useEffect(() => {
    if (gateway) {
      setFormData({
        gateway_type: gateway.gateway_type || 'SMS',
        provider_name: gateway.provider_name || 'SSL_WIRELESS',
        api_key: gateway.api_key || '',
        api_secret_or_token: gateway.api_secret_or_token || '',
        sender_id_or_phone: gateway.sender_id_or_phone || '',
        api_url: gateway.api_url || '',
        port: gateway.port || 587,
        use_tls_ssl: gateway.use_tls_ssl ?? true,
        is_active: gateway.is_active ?? true,
        extra_headers_or_params: gateway.extra_headers_or_params || {},
      });
    }
  }, [gateway]);

  const handleTypeChange = (typeVal: string) => {
    const gType = typeVal as GatewayType;
    const defaultProvider = PROVIDER_OPTIONS[gType]?.[0]?.value || 'SSL_WIRELESS';
    setFormData((prev) => ({
      ...prev,
      gateway_type: gType,
      provider_name: defaultProvider,
    }));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e && e.preventDefault) e.preventDefault();
    setSaving(true);

    try {
      if (gateway?.id) {
        await updateGateway(gateway.id, formData);
        showToast('Notification gateway updated successfully.', 'success');
      } else {
        await createGateway(formData);
        showToast('Notification gateway created successfully.', 'success');
      }
      clearDraft();
      onSaveSuccess?.();
    } catch (err: any) {
      showToast(err.message || 'Failed to save gateway config.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form onSubmit={handleSubmit} className="space-y-6 pt-2 @container">
        {/* Section 1: Channel & Provider */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2">
            <SignalIcon className="w-4 h-4 theme-accent shrink-0" />
            <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
              Channel &amp; Provider
            </h4>
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
            <CustomSelect
              label="Channel Type"
              options={GATEWAY_TYPE_OPTIONS}
              value={formData.gateway_type}
              onChange={handleTypeChange}
            />
            <CustomSelect
              label="Provider / Engine"
              options={PROVIDER_OPTIONS[formData.gateway_type] || []}
              value={formData.provider_name}
              onChange={(val: string) =>
                setFormData((prev) => ({ ...prev, provider_name: val as ProviderName }))
              }
            />
          </div>
        </div>

        {/* Section 2: Credentials & Authentication */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2">
            <SettingsIcon className="w-4 h-4 theme-accent shrink-0" />
            <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
              API Credentials &amp; Authentication
            </h4>
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
            {formData.gateway_type === 'SMS' && (
              <>
                <div className="@[480px]:col-span-2">
                  <CustomInput
                    label={
                      formData.provider_name === 'TWILIO'
                        ? 'Twilio Account SID'
                        : formData.provider_name === 'GREENWEB'
                        ? 'Greenweb Token'
                        : 'API Key / User ID'
                    }
                    placeholder="Enter API Key / Token"
                    value={formData.api_key}
                    onChange={(val: string) => setFormData((prev) => ({ ...prev, api_key: val }))}
                    required={formData.is_active}
                  />
                </div>

                {formData.provider_name === 'TWILIO' && (
                  <div className="@[480px]:col-span-2">
                    <CustomInput
                      label="Twilio Auth Token"
                      type="password"
                      placeholder="Enter Twilio Auth Token"
                      value={formData.api_secret_or_token}
                      onChange={(val: string) =>
                        setFormData((prev) => ({ ...prev, api_secret_or_token: val }))
                      }
                    />
                  </div>
                )}

                <CustomInput
                  label="Sender ID / Masking Name"
                  placeholder="e.g. TALEEMOS, 88096123456"
                  value={formData.sender_id_or_phone}
                  onChange={(val: string) =>
                    setFormData((prev) => ({ ...prev, sender_id_or_phone: val }))
                  }
                />

                <CustomInput
                  label="API Endpoint URL (Optional)"
                  placeholder="https://api.greenweb.com.bd/api.php"
                  value={formData.api_url}
                  onChange={(val: string) => setFormData((prev) => ({ ...prev, api_url: val }))}
                />
              </>
            )}

            {formData.gateway_type === 'WHATSAPP' && (
              <>
                <div className="@[480px]:col-span-2">
                  <CustomInput
                    label="Meta Phone Number ID"
                    placeholder="e.g. 10934823902349"
                    value={formData.api_key}
                    onChange={(val: string) => setFormData((prev) => ({ ...prev, api_key: val }))}
                    required={formData.is_active}
                  />
                </div>

                <div className="@[480px]:col-span-2">
                  <CustomInput
                    label="Permanent System User Token"
                    type="password"
                    placeholder="EAAG..."
                    value={formData.api_secret_or_token}
                    onChange={(val: string) =>
                      setFormData((prev) => ({ ...prev, api_secret_or_token: val }))
                    }
                    required={formData.is_active}
                  />
                </div>

                <div className="@[480px]:col-span-2">
                  <CustomInput
                    label="Display Sender Phone Number"
                    placeholder="e.g. +8801611722538"
                    value={formData.sender_id_or_phone}
                    onChange={(val: string) =>
                      setFormData((prev) => ({ ...prev, sender_id_or_phone: val }))
                    }
                  />
                </div>
              </>
            )}

            {formData.gateway_type === 'SMTP_EMAIL' && (
              <>
                <CustomInput
                  label="SMTP Server Host"
                  placeholder="smtp.gmail.com"
                  value={formData.api_url}
                  onChange={(val: string) => setFormData((prev) => ({ ...prev, api_url: val }))}
                />

                <CustomInput
                  label="SMTP Port"
                  type="number"
                  placeholder="587"
                  value={formData.port}
                  onChange={(val: string | number) =>
                    setFormData((prev) => ({ ...prev, port: Number(val) || 587 }))
                  }
                />

                <CustomInput
                  label="Username / Email"
                  placeholder="notifications@taleemos.edu.bd"
                  value={formData.api_key}
                  onChange={(val: string) => setFormData((prev) => ({ ...prev, api_key: val }))}
                />

                <CustomInput
                  label="SMTP Password / App Key"
                  type="password"
                  placeholder="Enter SMTP password"
                  value={formData.api_secret_or_token}
                  onChange={(val: string) =>
                    setFormData((prev) => ({ ...prev, api_secret_or_token: val }))
                  }
                />

                <div className="@[480px]:col-span-2">
                  <CustomInput
                    label="Sender From Name & Address"
                    placeholder="TaleemOS <notice@taleemos.edu.bd>"
                    value={formData.sender_id_or_phone}
                    onChange={(val: string) =>
                      setFormData((prev) => ({ ...prev, sender_id_or_phone: val }))
                    }
                  />
                </div>

                <div className="@[480px]:col-span-2 pt-1">
                  <CustomCheckbox
                    checked={Boolean(formData.use_tls_ssl)}
                    onChange={(checked) =>
                      setFormData((prev) => ({ ...prev, use_tls_ssl: checked }))
                    }
                    label="Use TLS / SSL Encryption"
                  />
                </div>
              </>
            )}

            {formData.gateway_type === 'TELEGRAM' && (
              <>
                <div className="@[480px]:col-span-2">
                  <CustomInput
                    label="Telegram Bot Token"
                    type="password"
                    placeholder="123456789:ABCdef..."
                    value={formData.api_secret_or_token}
                    onChange={(val: string) =>
                      setFormData((prev) => ({ ...prev, api_secret_or_token: val }))
                    }
                    required={formData.is_active}
                  />
                </div>

                <CustomInput
                  label="Default Channel / Chat ID"
                  placeholder="e.g. @taleemos_updates"
                  value={formData.sender_id_or_phone}
                  onChange={(val: string) =>
                    setFormData((prev) => ({ ...prev, sender_id_or_phone: val }))
                  }
                />

                <CustomInput
                  label="Bot Username"
                  placeholder="e.g. @TaleemOSBot"
                  value={formData.api_key}
                  onChange={(val: string) => setFormData((prev) => ({ ...prev, api_key: val }))}
                />
              </>
            )}

            {/* Active Toggle */}
            <div className="@[480px]:col-span-2 p-4 rounded-2xl theme-bg-app border-0 flex items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold theme-text-primary block">
                  Active Gateway Status
                </span>
                <span className="text-[11px] theme-text-secondary">
                  Enables this channel inside automated Trigger Rules immediately.
                </span>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={formData.is_active}
                onClick={() => setFormData((prev) => ({ ...prev, is_active: !prev.is_active }))}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center px-0.5 cursor-pointer rounded-full border-0 ring-0 transition-colors duration-200 focus:outline-none ${
                  formData.is_active ? 'theme-bg-accent' : 'bg-black/15 dark:bg-white/15'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-200 ${
                    formData.is_active ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        <DrawerFooter
          onCancel={onCancel}
          onSave={handleSubmit}
          isSubmitting={saving}
          saveLabel={gateway?.id ? 'Update Gateway' : 'Save Gateway'}
          autoSaveStatus={autoSaveStatus}
          lastSavedAt={lastSavedAt}
        />
      </form>
    </DrawerContainer>
  );
}
