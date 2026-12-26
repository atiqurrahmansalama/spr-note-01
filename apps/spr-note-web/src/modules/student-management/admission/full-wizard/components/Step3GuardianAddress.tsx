import React, { useMemo } from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import CustomButton from '@/components/ui/CustomButton';
import AddressPickerInput from '@/components/ui/AddressPickerInput';
import { LocationIcon, PhoneIcon, UsersIcon } from '@/components/ui/Icons';
import { getLocalizedValue, type LocalizedFieldInput } from '@/i18n/localizedEntity';
import { useStudentAdmissionTranslation } from '../../locales';
import { DEFAULT_RELATION_OPTIONS, hydrateI18nField } from '../constants';
import type {
  EffectiveAdmissionPolicy,
  FullAdmissionFormData,
  GuardianLookupResponse,
} from '../types';

export interface Step3GuardianAddressProps {
  sharedData: FullAdmissionFormData;
  setSharedData: React.Dispatch<React.SetStateAction<FullAdmissionFormData>>;
  effectivePolicy: EffectiveAdmissionPolicy;
  lookupLoading: boolean;
  lookupResults: GuardianLookupResponse | null;
  onAutoFillGuardian: () => void;
  sameAddress: boolean;
  onAddressClone: (checked: boolean) => void;
  onChange: (field: keyof FullAdmissionFormData, val: any) => void;
  onLocalizedChange: (
    scalarKey: keyof FullAdmissionFormData,
    i18nKey: keyof FullAdmissionFormData,
    val: LocalizedFieldInput
  ) => void;
}

export default function Step3GuardianAddress({
  sharedData,
  setSharedData,
  effectivePolicy,
  lookupLoading,
  lookupResults,
  onAutoFillGuardian,
  sameAddress,
  onAddressClone,
  onChange,
  onLocalizedChange,
}: Step3GuardianAddressProps) {
  const { t, language } = useStudentAdmissionTranslation();

  const relationOptions = useMemo(() => {
    const list = [...DEFAULT_RELATION_OPTIONS];
    if (sharedData.guardian_relation && !list.includes(sharedData.guardian_relation)) {
      list.unshift(sharedData.guardian_relation);
    }
    return list.map((rel) => ({ label: rel, value: rel }));
  }, [sharedData.guardian_relation]);

  const primaryGuardianNameVal = useMemo(
    () =>
      hydrateI18nField(
        sharedData.primary_guardian_name_i18n,
        sharedData.primary_guardian_name
      ),
    [sharedData.primary_guardian_name_i18n, sharedData.primary_guardian_name]
  );

  const fatherNameVal = useMemo(
    () => hydrateI18nField(sharedData.father_name_i18n, sharedData.father_name),
    [sharedData.father_name_i18n, sharedData.father_name]
  );

  const fatherOccupationVal = useMemo(
    () => hydrateI18nField(sharedData.father_occupation_i18n, sharedData.father_occupation),
    [sharedData.father_occupation_i18n, sharedData.father_occupation]
  );

  const motherNameVal = useMemo(
    () => hydrateI18nField(sharedData.mother_name_i18n, sharedData.mother_name),
    [sharedData.mother_name_i18n, sharedData.mother_name]
  );

  const motherOccupationVal = useMemo(
    () => hydrateI18nField(sharedData.mother_occupation_i18n, sharedData.mother_occupation),
    [sharedData.mother_occupation_i18n, sharedData.mother_occupation]
  );

  return (
    <div className="@container space-y-5 animate-fade-in">
      {/* Guardian Sibling Lookup Banners */}
      {lookupLoading && (
        <div className="p-4 theme-bg-surface rounded-2xl border-0 text-xs theme-accent animate-pulse font-semibold shadow-xs">
          {t('step3.lookupSearching', 'Searching parent profile database...')}
        </div>
      )}

      {lookupResults && lookupResults.guardian && (
        <div className="p-4 theme-bg-accent-soft border-0 rounded-2xl text-xs theme-accent flex flex-col @[520px]:flex-row justify-between items-start @[520px]:items-center gap-3 shadow-xs">
          <div className="leading-relaxed">
            <span className="font-bold">
              {t('step3.lookupMatchFound', 'Database Match Found:')}
            </span>{' '}
            {t('step3.lookupSiblings', 'Registered siblings:')}{' '}
            <span className="font-semibold underline">
              {lookupResults.siblings
                .map((sib) => getLocalizedValue(sib.name_i18n, language) || sib.name)
                .join(', ')}
            </span>
          </div>
          <CustomButton type="button" variant="primary" size="xs" onClick={onAutoFillGuardian}>
            {t('step3.autoFillParentInfo', 'Auto-fill Parent Info')}
          </CustomButton>
        </div>
      )}

      {/* Section 1: Primary Guardian & Official Contact */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-4">
        <div className="flex items-center gap-2 pb-1">
          <PhoneIcon className="w-4 h-4 theme-accent shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
            {t('step3.primaryGuardianSection', 'Primary Guardian & Contact')}
          </h3>
        </div>

        <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[760px]:grid-cols-3 gap-4 items-start">
          <CustomInput
            multiLanguage={true}
            label={t('step3.primaryGuardianName', 'Primary Guardian Name')}
            value={primaryGuardianNameVal}
            onChange={(val: LocalizedFieldInput) =>
              onLocalizedChange('primary_guardian_name', 'primary_guardian_name_i18n', val)
            }
            placeholder={t(
              'step3.primaryGuardianNamePlaceholder',
              'Primary guardian full name'
            )}
          />

          <div data-field-id="guardian_phone">
            <CustomInput
              id="adm-field-guardian_phone"
              type="phone"
              label={t('step3.guardianPhone', 'Primary Guardian Phone')}
              required
              value={sharedData.guardian_phone || ''}
              onChange={(val: string) => onChange('guardian_phone', val)}
              placeholder={t(
                'step3.guardianPhonePlaceholder',
                'Official SMS mobile (e.g. 01712345678)'
              )}
            />
          </div>

          <div data-field-id="guardian_relation">
            <CustomSelect
              label={t('step3.guardianRelation', 'Guardian Relation')}
              required
              searchable={false}
              allowCustom={true}
              customOptionLabel={t('step2.customValueAction', 'Use custom:')}
              options={relationOptions}
              value={sharedData.guardian_relation || ''}
              onChange={(val: string) => {
                setSharedData((prev) => ({
                  ...prev,
                  guardian_relation: val || '',
                  guardian_relation_i18n: val ? { en: val } : {},
                }));
              }}
              placeholder={t(
                'step3.guardianRelationPlaceholder',
                'Select or type relation (Father, Mother...)'
              )}
            />
          </div>
        </div>

        <div className={`grid grid-cols-1 ${effectivePolicy.emergencyPhoneVisible ? '@[520px]:grid-cols-2 @[780px]:grid-cols-3' : '@[520px]:grid-cols-2'} gap-4 items-start`}>
          <div data-field-id="primary_guardian_email">
            <CustomInput
              id="adm-field-primary_guardian_email"
              type="email"
              label={t('step3.guardianEmail', 'Primary Guardian Email')}
              value={sharedData.primary_guardian_email || ''}
              onChange={(val: string) => onChange('primary_guardian_email', val)}
              placeholder={t('step3.guardianEmailPlaceholder', 'guardian@example.com')}
            />
          </div>

          <CustomInput
            type="nid"
            label={t('step3.guardianNid', 'Guardian NID Number')}
            value={sharedData.guardian_nid || ''}
            onChange={(val: string) => onChange('guardian_nid', val)}
            placeholder={t('step3.guardianNidPlaceholder', 'Optional 10/13/17-digit NID')}
          />

          {effectivePolicy.emergencyPhoneVisible && (
            <div className="@[520px]:col-span-2 @[780px]:col-span-1">
              <CustomInput
                type="phone"
                label={t('step3.emergencyPhone', 'Emergency Alternate Phone')}
                value={sharedData.emergency_contact_phone || ''}
                onChange={(val: string) => onChange('emergency_contact_phone', val)}
                placeholder={t('step3.emergencyPhonePlaceholder', 'Alternate contact number')}
              />
            </div>
          )}
        </div>
      </div>

      {/* Section 2: Parents Details (Symmetric Father & Mother rows) */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-5">
        <div className="flex items-center gap-2 pb-1">
          <UsersIcon className="w-4 h-4 theme-accent shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
            {t('step3.parentsSection', 'Parents Details')}
          </h3>
        </div>

        {/* Father Row */}
        <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[760px]:grid-cols-3 gap-4 items-start">
          <div data-field-id="father_name">
            <CustomInput
              id="adm-field-father_name"
              multiLanguage={true}
              required
              requireEnglish={true}
              label={t('step3.fatherName', 'Father Name')}
              value={fatherNameVal}
              onChange={(val: LocalizedFieldInput) =>
                onLocalizedChange('father_name', 'father_name_i18n', val)
              }
              placeholder={t('step3.fatherNamePlaceholder', 'Father full name')}
            />
          </div>

          <CustomInput
            type="phone"
            label={t('step3.fatherPhone', 'Father Phone')}
            value={sharedData.father_phone || ''}
            onChange={(val: string) => onChange('father_phone', val)}
            placeholder={t('step3.fatherPhonePlaceholder', 'Father mobile number')}
          />

          <CustomInput
            multiLanguage={true}
            label={t('step3.fatherOccupation', 'Father Occupation')}
            value={fatherOccupationVal}
            onChange={(val: LocalizedFieldInput) =>
              onLocalizedChange('father_occupation', 'father_occupation_i18n', val)
            }
            placeholder={t('step3.fatherOccupationPlaceholder', 'e.g. Business, Teacher')}
          />
        </div>

        {/* Mother Row (Matching Name / Phone / Occupation order) */}
        {(effectivePolicy.motherNameVisible || effectivePolicy.motherPhoneVisible) && (
          <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[760px]:grid-cols-3 gap-4 items-start">
            {effectivePolicy.motherNameVisible && (
              <div data-field-id="mother_name">
                <CustomInput
                  id="adm-field-mother_name"
                  multiLanguage={true}
                  required
                  requireEnglish={true}
                  label={t('step3.motherName', 'Mother Name')}
                  value={motherNameVal}
                  onChange={(val: LocalizedFieldInput) =>
                    onLocalizedChange('mother_name', 'mother_name_i18n', val)
                  }
                  placeholder={t('step3.motherNamePlaceholder', 'Mother full name')}
                />
              </div>
            )}

            {effectivePolicy.motherPhoneVisible && (
              <CustomInput
                type="phone"
                label={t('step3.motherPhone', 'Mother Phone')}
                value={sharedData.mother_phone || ''}
                onChange={(val: string) => onChange('mother_phone', val)}
                placeholder={t('step3.motherPhonePlaceholder', 'Mother mobile number')}
              />
            )}

            {effectivePolicy.motherNameVisible && (
              <CustomInput
                multiLanguage={true}
                label={t('step3.motherOccupation', 'Mother Occupation')}
                value={motherOccupationVal}
                onChange={(val: LocalizedFieldInput) =>
                  onLocalizedChange('mother_occupation', 'mother_occupation_i18n', val)
                }
                placeholder={t('step3.motherOccupationPlaceholder', 'e.g. Homemaker, Teacher')}
              />
            )}
          </div>
        )}
      </div>

      {/* Section 3: Dual Residential Address */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-5">
        <div className="flex items-center gap-2 pb-1">
          <LocationIcon className="w-4 h-4 theme-accent shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
            {t('step3.addressSection', 'Residential Address')}
          </h3>
        </div>

        <AddressPickerInput
          value={{
            division: sharedData.division,
            district: sharedData.district,
            upazila: sharedData.thana_or_upazila,
            post_code: sharedData.post_code,
            street_address: sharedData.street_address,
            street_address_i18n: sharedData.street_address_i18n,
            latitude: sharedData.latitude,
            longitude: sharedData.longitude,
            map_place_id: sharedData.map_place_id,
          }}
          onChange={(addr: Record<string, any>) => {
            setSharedData((prev) => ({
              ...prev,
              division: addr.division || '',
              district: addr.district || '',
              thana_or_upazila: addr.upazila || addr.thana_or_upazila || '',
              post_code: addr.post_code || '',
              street_address: addr.street_address || '',
              street_address_i18n: addr.street_address_i18n || prev.street_address_i18n,
              latitude: addr.latitude != null ? addr.latitude : prev.latitude,
              longitude: addr.longitude != null ? addr.longitude : prev.longitude,
              map_place_id: addr.map_place_id || prev.map_place_id,
            }));
          }}
          title={t('step3.presentAddressTitle', 'Present Address & Geolocation')}
          multiLanguageStreet={true}
          streetAddressLabel={t('step3.streetLabel', 'Street / Village Address')}
          streetAddressPlaceholder={t(
            'step3.streetPlaceholder',
            'e.g. House 14, Road 5, Sector 4, Uttara, Dhaka-1230'
          )}
          required
        />

        <div className="p-4 rounded-2xl theme-bg-app border-0">
          <CustomCheckbox
            checked={sameAddress}
            onChange={(checked: boolean) => onAddressClone(checked)}
            label={t('step3.sameAddressLabel', 'Permanent address is the same as present address')}
            size="md"
          />
        </div>

        {!sameAddress && (
          <div className="pt-2 animate-fade-in">
            <AddressPickerInput
              value={{
                division: sharedData.perm_division,
                district: sharedData.perm_district,
                upazila: sharedData.perm_thana,
                post_code: sharedData.perm_post_code,
                street_address: sharedData.perm_street,
                street_address_i18n: sharedData.perm_street_i18n,
                latitude: sharedData.perm_latitude,
                longitude: sharedData.perm_longitude,
                map_place_id: sharedData.perm_map_place_id,
              }}
              onChange={(addr: Record<string, any>) => {
                setSharedData((prev) => ({
                  ...prev,
                  perm_division: addr.division || '',
                  perm_district: addr.district || '',
                  perm_thana: addr.upazila || addr.thana_or_upazila || '',
                  perm_post_code: addr.post_code || '',
                  perm_street: addr.street_address || '',
                  perm_street_i18n: addr.street_address_i18n || prev.perm_street_i18n,
                  perm_latitude: addr.latitude != null ? addr.latitude : prev.perm_latitude,
                  perm_longitude: addr.longitude != null ? addr.longitude : prev.perm_longitude,
                  perm_map_place_id: addr.map_place_id || prev.perm_map_place_id,
                }));
              }}
              title={t('step3.permanentAddressTitle', 'Permanent Address')}
              multiLanguageStreet={true}
              streetAddressLabel={t('step3.streetLabel', 'Street / Village Address')}
              streetAddressPlaceholder={t(
                'step3.streetPlaceholder',
                'e.g. House 14, Road 5, Sector 4, Uttara, Dhaka-1230'
              )}
            />
          </div>
        )}
      </div>
    </div>
  );
}
