import React, { useMemo } from 'react';
import CustomSelect from '@/components/ui/CustomSelect';
import { BellIcon } from '@/components/ui/Icons';
import { useNotificationsAdminTranslation } from '../locales';
import type { TriggerChannel } from '@/types/notifications';

export interface BroadcastChannelSelectorProps {
  selectedChannels: TriggerChannel[];
  onChangeChannels: (channels: TriggerChannel[]) => void;
  titleOverride?: string;
}

const ALL_CONCRETE_CHANNELS: TriggerChannel[] = [
  'IN_APP',
  'SMS',
  'WHATSAPP',
  'EMAIL',
  'TELEGRAM',
];

const CHANNEL_OPTIONS = [
  { value: 'ALL', label: 'All Channels' },
  { value: 'IN_APP', label: 'In-App Bell' },
  { value: 'SMS', label: 'SMS' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'TELEGRAM', label: 'Telegram' },
];

export default function BroadcastChannelSelector({
  selectedChannels,
  onChangeChannels,
  titleOverride,
}: BroadcastChannelSelectorProps) {
  const { t } = useNotificationsAdminTranslation();

  const selectValue = useMemo(() => {
    const hasAll = ALL_CONCRETE_CHANNELS.every((c) => selectedChannels.includes(c));
    return hasAll ? ['ALL'] : selectedChannels;
  }, [selectedChannels]);

  return (
    <div className="@container">
      <CustomSelect
        label={titleOverride || t('broadcast.channelsStep', '2. Dispatch Channels')}
        icon={BellIcon}
        multiple
        options={CHANNEL_OPTIONS}
        value={selectValue}
        placeholder="Select dispatch channels..."
        onChange={(nextValues: string[]) => {
          const list = Array.isArray(nextValues) ? nextValues : [];
          onChangeChannels(
            list.includes('ALL') ? [...ALL_CONCRETE_CHANNELS] : (list as TriggerChannel[])
          );
        }}
      />
    </div>
  );
}
