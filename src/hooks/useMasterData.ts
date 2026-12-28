import { useState, useEffect } from 'react';
import {
  collection,
  onSnapshot,
  query,
  orderBy,
  addDoc,
  updateDoc,
  doc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { LocationItem, CategoryItem } from '../types';
import { seedInitialDataIfNeeded } from '../firebase/seed';

// Firestore rejects `undefined` field values.
function withoutUndefined<T extends object>(data: T): Partial<T> {
  return Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined)) as Partial<T>;
}

export function useMasterData() {
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);

    const locCol = collection(db, 'locations');
    const catCol = collection(db, 'categories');

    let locReady = false;
    let catReady = false;
    const markReady = () => {
      if (locReady && catReady) setLoading(false);
    };

    const unsubLoc = onSnapshot(
      locCol,
      (snapshot) => {
        const items = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<LocationItem, 'id'>),
        }));
        items.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
        setLocations(items);
        locReady = true;
        markReady();
      },
      (firestoreError) => {
        console.error('Locations subscription failed:', firestoreError);
        setError('تعذر تحميل المواقع.');
        locReady = true;
        markReady();
      }
    );

    const unsubCat = onSnapshot(
      catCol,
      (snapshot) => {
        const items = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<CategoryItem, 'id'>),
        }));
        items.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
        setCategories(items);
        catReady = true;
        markReady();
      },
      (firestoreError) => {
        console.error('Categories subscription failed:', firestoreError);
        setError('تعذر تحميل التصنيفات.');
        catReady = true;
        markReady();
      }
    );

    return () => {
      unsubLoc();
      unsubCat();
    };
  }, []);

  const addBuilding = async (name: string) => {
    try {
      await addDoc(collection(db, 'locations'), {
        name: name.trim(),
        type: 'building',
        parentId: null,
        active: true,
        createdAt: serverTimestamp(),
      });
    } catch (writeError) {
      console.error('Add building failed:', writeError);
      throw new Error('تعذر إضافة المبنى.');
    }
  };

  const updateBuilding = async (id: string, name: string) => {
    try {
      await updateDoc(doc(db, 'locations', id), {
        name: name.trim(),
        type: 'building',
      });
    } catch (writeError) {
      console.error('Update building failed:', writeError);
      throw new Error('تعذر حفظ المبنى.');
    }
  };

  const addDepartment = async (buildingId: string, name: string, departmentHeadName?: string) => {
    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        type: 'department',
        parentId: buildingId,
        active: true,
        createdAt: serverTimestamp(),
      };
      if (departmentHeadName?.trim()) {
        payload.departmentHeadName = departmentHeadName.trim();
      }
      await addDoc(collection(db, 'locations'), payload);
    } catch (writeError) {
      console.error('Add department failed:', writeError);
      throw new Error('تعذر إضافة القسم.');
    }
  };

  const updateDepartment = async (
    id: string,
    data: { name?: string; departmentHeadName?: string | null; active?: boolean }
  ) => {
    try {
      const payload: Record<string, unknown> = {};
      if (data.name !== undefined) payload.name = data.name.trim();
      if (data.departmentHeadName !== undefined) {
        payload.departmentHeadName = data.departmentHeadName ? data.departmentHeadName.trim() : null;
      }
      if (data.active !== undefined) payload.active = data.active;
      await updateDoc(doc(db, 'locations', id), payload);
    } catch (writeError) {
      console.error('Update department failed:', writeError);
      throw new Error('تعذر حفظ القسم.');
    }
  };

  const addLocation = async (data: Omit<LocationItem, 'id' | 'createdAt' | 'active'>) => {
    try {
      await addDoc(collection(db, 'locations'), {
        ...withoutUndefined(data),
        active: true,
        createdAt: serverTimestamp(),
      });
    } catch (writeError) {
      console.error('Add location failed:', writeError);
      throw new Error('تعذر إضافة الموقع.');
    }
  };

  const updateLocation = async (id: string, data: Partial<Omit<LocationItem, 'id'>>) => {
    try {
      await updateDoc(doc(db, 'locations', id), withoutUndefined(data));
    } catch (writeError) {
      console.error('Update location failed:', writeError);
      throw new Error('تعذر حفظ الموقع.');
    }
  };

  const addCategory = async (data: Omit<CategoryItem, 'id' | 'createdAt' | 'active'>) => {
    try {
      await addDoc(collection(db, 'categories'), {
        ...withoutUndefined(data),
        active: true,
        createdAt: serverTimestamp(),
      });
    } catch (writeError) {
      console.error('Add category failed:', writeError);
      throw new Error('تعذر إضافة التصنيف.');
    }
  };

  const updateCategory = async (id: string, data: Partial<Omit<CategoryItem, 'id'>>) => {
    try {
      await updateDoc(doc(db, 'categories', id), withoutUndefined(data));
    } catch (writeError) {
      console.error('Update category failed:', writeError);
      throw new Error('تعذر حفظ التصنيف.');
    }
  };

  const seedDefaults = async () => {
    try {
      await seedInitialDataIfNeeded();
    } catch {
      throw new Error('تعذر إضافة القائمة الأساسية.');
    }
  };

  const buildings = locations.filter((l) => l.type === 'building' || (!l.type && !l.parentId));
  const activeBuildings = buildings.filter((b) => b.active !== false);

  const departments = locations.filter((l) => l.type === 'department');
  const activeDepartments = departments.filter((d) => d.active !== false);

  const getDepartmentsForBuilding = (buildingId: string) =>
    departments.filter((d) => d.parentId === buildingId);

  const getActiveDepartmentsForBuilding = (buildingId: string) =>
    activeDepartments.filter((d) => d.parentId === buildingId);

  return {
    locations,
    activeLocations: locations.filter((l) => l.active !== false),
    buildings,
    activeBuildings,
    departments,
    activeDepartments,
    getDepartmentsForBuilding,
    getActiveDepartmentsForBuilding,
    categories,
    activeCategories: categories.filter((c) => c.active !== false),
    loading,
    error,
    addBuilding,
    updateBuilding,
    addDepartment,
    updateDepartment,
    addLocation,
    updateLocation,
    addCategory,
    updateCategory,
    seedDefaults,
  };
}

export type MasterData = ReturnType<typeof useMasterData>;
