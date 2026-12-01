import { useState, useEffect, useCallback } from 'react';
import { getDepartments } from '@/api/academy';
import { fetchWithAuth } from '@/utils/authService';

export interface AttendanceMetadataResult {
  departments: any[];
  classes: any[];
  sections: any[];
  groups: any[];
  teachers: any[];
  metadataLoaded: boolean;
  reloadMetadata: () => void;
}

/**
 * Loads Department, Class, Section, Group, and (optionally) Teacher lookups
 * once per tenant in a single parallel batch across Residential and Class Attendance.
 */
export function useAttendanceMetadata(
  activeTenantId?: string | null,
  options: { includeTeachers?: boolean } = {}
): AttendanceMetadataResult {
  const { includeTeachers = false } = options;
  const [departments, setDepartments] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [sections, setSections] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [metadataLoaded, setMetadataLoaded] = useState<boolean>(false);

  const fetchAllMetadata = useCallback(async () => {
    try {
      setMetadataLoaded(false);
      const requests: Array<Promise<any>> = [
        getDepartments({ page_size: 500, all: true }),
        fetchWithAuth('/api/v1/classes/?page_size=500&all=true'),
        fetchWithAuth('/api/v1/academy/sections/?page_size=500'),
        fetchWithAuth('/api/v1/groups/?page_size=500'),
      ];
      if (includeTeachers) {
        requests.push(fetchWithAuth('/api/v1/staff/?page_size=500'));
      }

      const results = await Promise.allSettled(requests);
      const [deptRes, clsRes, secRes, grpRes, staffRes] = results;

      if (deptRes?.status === 'fulfilled') {
        const dData = deptRes.value;
        setDepartments(Array.isArray(dData) ? dData : dData?.results || []);
      }

      if (clsRes?.status === 'fulfilled' && clsRes.value?.ok) {
        const cData = await clsRes.value.json();
        setClasses(Array.isArray(cData) ? cData : cData?.results || []);
      }

      if (secRes?.status === 'fulfilled' && secRes.value?.ok) {
        const sData = await secRes.value.json();
        setSections(Array.isArray(sData) ? sData : sData?.results || []);
      }

      if (grpRes?.status === 'fulfilled' && grpRes.value?.ok) {
        const gData = await grpRes.value.json();
        setGroups(Array.isArray(gData) ? gData : gData?.results || []);
      }

      if (staffRes?.status === 'fulfilled' && staffRes.value?.ok) {
        const tData = await staffRes.value.json();
        setTeachers(Array.isArray(tData) ? tData : tData?.results || []);
      }
    } catch (err) {
      console.error('[useAttendanceMetadata] Failed loading metadata:', err);
    } finally {
      setMetadataLoaded(true);
    }
  }, [includeTeachers]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (active) await fetchAllMetadata();
    };
    run();

    const handleTenantChanged = () => {
      if (active) fetchAllMetadata();
    };
    window.addEventListener('spr_tenant_changed', handleTenantChanged);
    return () => {
      active = false;
      window.removeEventListener('spr_tenant_changed', handleTenantChanged);
    };
  }, [activeTenantId, fetchAllMetadata]);

  return {
    departments,
    classes,
    sections,
    groups,
    teachers,
    metadataLoaded,
    reloadMetadata: fetchAllMetadata,
  };
}
