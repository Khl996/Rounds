import React, { useState } from 'react';
import { ArrowRight, ChevronLeft, Edit2, Plus } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useUsers } from '../../hooks/useUsers';
import { MasterData } from '../../hooks/useMasterData';
import { AppUser, CategoryItem, LocationItem, UserRole } from '../../types';
import { Button } from '../../components/ui/Button';
import { Segmented } from '../../components/ui/Segmented';
import { Sheet } from '../../components/ui/Sheet';
import { ErrorText, Field, inputClass } from '../../components/ui/Field';
import { useToast } from '../../components/ui/Toast';
import { formatCount } from '../../utils/formatters';

type AdminTab = 'users' | 'locations' | 'categories';

type Editing =
  | { kind: 'user'; item?: AppUser }
  | { kind: 'building'; item?: LocationItem }
  | { kind: 'department'; buildingId: string; item?: LocationItem }
  | { kind: 'category'; item?: CategoryItem };

// Only TWO business roles exposed in UI: إدارة and مشرف
const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: 'management', label: 'إدارة' },
  { value: 'supervisor', label: 'مشرف' },
];

export const AdminManagementView: React.FC<{ master: MasterData }> = ({ master }) => {
  const { appUser } = useAuth();
  const { users, loading: usersLoading, error: usersError, updateUser } = useUsers();
  const showToast = useToast();
  const [tab, setTab] = useState<AdminTab>('users');
  const [selectedBuilding, setSelectedBuilding] = useState<LocationItem | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [seeding, setSeeding] = useState(false);

  const seed = async () => {
    setSeeding(true);
    try {
      await master.seedDefaults();
      showToast('أُضيفت القائمة الأساسية');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذرت الإضافة');
    }
    setSeeding(false);
  };

  const handleTabChange = (next: AdminTab) => {
    setTab(next);
    setSelectedBuilding(null);
  };

  // If selected building was updated in master data, keep reference fresh
  const currentBuilding = selectedBuilding
    ? master.buildings.find((b) => b.id === selectedBuilding.id) || selectedBuilding
    : null;

  const currentDepartments = currentBuilding
    ? master.getDepartmentsForBuilding(currentBuilding.id)
    : [];

  const countLabel =
    tab === 'users'
      ? formatCount(users.length, {
          zero: 'لا يوجد مستخدمون',
          one: 'مستخدم واحد',
          two: 'مستخدمان',
          few: 'مستخدمين',
          many: 'مستخدمًا',
        })
      : tab === 'locations'
        ? currentBuilding
          ? formatCount(currentDepartments.length, {
              zero: 'لا توجد أقسام',
              one: 'قسم واحد',
              two: 'قسمان',
              few: 'أقسام',
              many: 'قسمًا',
            })
          : formatCount(master.buildings.length, {
              zero: 'لا توجد مبانٍ',
              one: 'مبنى واحد',
              two: 'مبنيان',
              few: 'مبانٍ',
              many: 'مبنى',
            })
        : formatCount(master.categories.length, {
            zero: 'لا توجد تصنيفات',
            one: 'تصنيف واحد',
            two: 'تصنيفان',
            few: 'تصنيفات',
            many: 'تصنيفًا',
          });

  return (
    <div className="mx-auto max-w-2xl px-4 pt-6 pb-28 sm:pb-12">
      <h1 className="text-xl font-bold text-slate-900">الإدارة</h1>

      <Segmented
        className="mt-4"
        value={tab}
        onChange={handleTabChange}
        options={[
          { value: 'users', label: 'المستخدمون' },
          { value: 'locations', label: 'المواقع' },
          { value: 'categories', label: 'التصنيفات' },
        ]}
      />

      {/* Locations Sub-header / Back button when inside a building */}
      {tab === 'locations' && currentBuilding ? (
        <div className="mt-4 space-y-3">
          <button
            type="button"
            onClick={() => setSelectedBuilding(null)}
            className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-sky-700 hover:text-sky-800"
          >
            <ArrowRight className="size-4" />
            العودة إلى المباني
          </button>

          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4">
            <div className="min-w-0">
              <span className="text-xs font-semibold text-sky-600">المبنى المحدد</span>
              <h2 className="text-lg font-bold text-slate-900">{currentBuilding.name}</h2>
              <p className="text-xs text-slate-500">
                {currentDepartments.length === 0
                  ? 'بدون أقسام (تسجل الملاحظات على المبنى مباشرة)'
                  : `${currentDepartments.length} أقسام تابعة`}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setEditing({ kind: 'building', item: currentBuilding })}
            >
              <Edit2 className="size-3.5" />
              تعديل المبنى
            </Button>
          </div>

          <div className="flex items-center justify-between pt-2">
            <p className="px-1 text-sm text-slate-500">
              الأقسام ({countLabel})
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                setEditing({ kind: 'department', buildingId: currentBuilding.id })
              }
            >
              <Plus className="size-4" />
              إضافة قسم
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-5 flex items-center justify-between">
          <p className="px-1 text-sm text-slate-500">{countLabel}</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              setEditing(
                tab === 'users'
                  ? { kind: 'user' }
                  : tab === 'locations'
                    ? { kind: 'building' }
                    : { kind: 'category' }
              )
            }
          >
            <Plus className="size-4" />
            {tab === 'locations' ? 'إضافة مبنى' : 'إضافة'}
          </Button>
        </div>
      )}

      {(usersError || master.error) && (
        <p className="mt-3 text-sm text-red-600">{tab === 'users' ? usersError : master.error}</p>
      )}

      {/* Users Tab */}
      {tab === 'users' && !usersLoading && (
        <div className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {users.map((user) => {
            const roleLabel =
              user.role === 'admin' ? 'إدارة' : user.role === 'management' ? 'إدارة' : 'مشرف';
            const displayIdentifier =
              user.username ||
              (user.email.endsWith('@rounds.app') ? user.email.replace('@rounds.app', '') : user.email);
            return (
              <AdminRow
                key={user.id}
                title={user.id === appUser?.id ? `${user.fullName} (أنت)` : user.fullName}
                subtitle={
                  <>
                    {roleLabel} · <span dir="ltr">{displayIdentifier}</span>
                  </>
                }
                inactive={!user.active}
                onClick={() => setEditing({ kind: 'user', item: user })}
              />
            );
          })}
        </div>
      )}

      {/* Locations Tab: Level 1 (Buildings List) */}
      {tab === 'locations' && !currentBuilding && (
        <div className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {master.buildings.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-slate-500">لا توجد مبانٍ مضافة بعد.</p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-4"
                disabled={seeding}
                onClick={seed}
              >
                إضافة القائمة الأساسية
              </Button>
            </div>
          ) : (
            master.buildings.map((bldg) => {
              const depts = master.getDepartmentsForBuilding(bldg.id);
              const deptLabel =
                depts.length > 0
                  ? `${depts.length} ${
                      depts.length === 1
                        ? 'قسم'
                        : depts.length === 2
                          ? 'قسمان'
                          : depts.length <= 10
                            ? 'أقسام'
                            : 'قسمًا'
                    }`
                  : 'بدون أقسام';
              return (
                <div key={bldg.id} className="flex items-center justify-between pr-4 hover:bg-slate-50">
                  <button
                    type="button"
                    onClick={() => setSelectedBuilding(bldg)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 py-3.5 text-start"
                  >
                    <span className="min-w-0">
                      <span
                        className={`block truncate text-[15px] font-medium ${
                          bldg.active === false ? 'text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {bldg.name}
                      </span>
                      <span className="mt-0.5 block truncate text-[13px] text-slate-500">
                        {deptLabel}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 pl-2 text-slate-400">
                      {bldg.active === false && <span className="text-xs">معطّل</span>}
                      <span className="text-xs text-sky-700 font-medium">فتح الأقسام</span>
                      <ChevronLeft className="size-5" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing({ kind: 'building', item: bldg })}
                    className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 ml-2"
                    title="تعديل المبنى"
                  >
                    <Edit2 className="size-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Locations Tab: Level 2 (Departments List inside selected building) */}
      {tab === 'locations' && currentBuilding && (
        <div className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {currentDepartments.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-slate-500">
                لا توجد أقسام في هذا المبنى بعد.
              </p>
              <p className="mt-1 text-xs text-slate-400">
                يمكن للمشرفين تسجيل الملاحظات على المبنى مباشرة، أو يمكنك إضافة أقسام له.
              </p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={() =>
                  setEditing({ kind: 'department', buildingId: currentBuilding.id })
                }
              >
                <Plus className="size-4" />
                إضافة قسم جديد
              </Button>
            </div>
          ) : (
            currentDepartments.map((dept) => (
              <AdminRow
                key={dept.id}
                title={dept.name}
                subtitle={
                  dept.departmentHeadName ? (
                    <>رئيس القسم: {dept.departmentHeadName}</>
                  ) : (
                    'بدون رئيس قسم محدد'
                  )
                }
                inactive={dept.active === false}
                onClick={() =>
                  setEditing({
                    kind: 'department',
                    buildingId: currentBuilding.id,
                    item: dept,
                  })
                }
              />
            ))
          )}
        </div>
      )}

      {/* Categories Tab */}
      {tab === 'categories' && (
        <div className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {master.categories.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-slate-500">لا توجد تصنيفات مضافة بعد.</p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-4"
                disabled={seeding}
                onClick={seed}
              >
                إضافة القائمة الأساسية
              </Button>
            </div>
          ) : (
            master.categories.map((cat) => (
              <AdminRow
                key={cat.id}
                title={cat.name}
                inactive={cat.active === false}
                onClick={() => setEditing({ kind: 'category', item: cat })}
              />
            ))
          )}
        </div>
      )}

      {/* Sheets */}
      {editing?.kind === 'user' && (
        <UserSheet
          user={editing.item}
          isSelf={editing.item?.id === appUser?.id}
          onUpdate={updateUser}
          onClose={() => setEditing(null)}
        />
      )}

      {editing?.kind === 'building' && (
        <BuildingSheet
          building={editing.item}
          master={master}
          onClose={() => setEditing(null)}
        />
      )}

      {editing?.kind === 'department' && (
        <DepartmentSheet
          buildingId={editing.buildingId}
          department={editing.item}
          master={master}
          onClose={() => setEditing(null)}
        />
      )}

      {editing?.kind === 'category' && (
        <CategorySheet
          category={editing.item}
          master={master}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
};

const AdminRow: React.FC<{
  title: string;
  subtitle?: React.ReactNode;
  inactive?: boolean;
  onClick: () => void;
}> = ({ title, subtitle, inactive, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-start transition-colors hover:bg-slate-50 active:bg-slate-100"
  >
    <span className="min-w-0">
      <span className={`block truncate text-[15px] ${inactive ? 'text-slate-400' : 'text-slate-900'}`}>{title}</span>
      {subtitle && <span className="mt-0.5 block truncate text-[13px] text-slate-500">{subtitle}</span>}
    </span>
    <span className="flex shrink-0 items-center gap-2 text-slate-400">
      {inactive && <span className="text-xs">معطّل</span>}
      <ChevronLeft className="size-5" />
    </span>
  </button>
);

interface EditSheetProps {
  title: string;
  onClose: () => void;
  onSave: () => Promise<void>;
  /** Activate / deactivate action for existing items. */
  toggle?: { label: string; run: () => Promise<void> };
  children: React.ReactNode;
}

const EditSheet: React.FC<EditSheetProps> = ({ title, onClose, onSave, toggle, children }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الحفظ.');
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        <div className="space-y-2">
          {error && <ErrorText>{error}</ErrorText>}
          <Button type="submit" form="admin-edit-form" size="lg" full disabled={busy}>
            {busy ? 'جارٍ الحفظ…' : 'حفظ'}
          </Button>
          {toggle && (
            <Button variant="ghost" full disabled={busy} onClick={() => run(toggle.run)}>
              {toggle.label}
            </Button>
          )}
        </div>
      }
    >
      <form
        id="admin-edit-form"
        className="space-y-4 pt-1"
        onSubmit={(e) => {
          e.preventDefault();
          run(onSave);
        }}
      >
        {children}
      </form>
    </Sheet>
  );
};

const UserSheet: React.FC<{
  user?: AppUser;
  isSelf: boolean;
  onUpdate: ReturnType<typeof useUsers>['updateUser'];
  onClose: () => void;
}> = ({ user, isSelf, onUpdate: updateUser, onClose }) => {
  const { createUserInSystem } = useAuth();
  const showToast = useToast();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  // Business role is either management (إدارة) or supervisor (مشرف)
  const [role, setRole] = useState<UserRole>(user?.role === 'admin' ? 'management' : user?.role ?? 'supervisor');

  const save = async () => {
    if (!fullName.trim()) throw new Error('اكتب الاسم.');
    if (user) {
      // If user was technical admin, preserve admin role; otherwise use selected business role
      const nextRole = user.role === 'admin' ? 'admin' : role;
      await updateUser(user.id, { fullName: fullName.trim(), ...(isSelf ? {} : { role: nextRole }) });
      showToast('تم الحفظ');
    } else {
      if (!identifier.trim()) throw new Error('اكتب اسم المستخدم.');
      if (password.length < 6) throw new Error('كلمة المرور 6 أحرف على الأقل.');
      await createUserInSystem(fullName.trim(), identifier.trim(), password, role);
      showToast('أُضيف المستخدم');
    }
    onClose();
  };

  const toggle =
    user && !isSelf && user.role !== 'admin'
      ? {
          label: user.active ? 'تعطيل الحساب' : 'تفعيل الحساب',
          run: async () => {
            await updateUser(user.id, { active: !user.active });
            showToast(user.active ? 'عُطّل الحساب' : 'فُعّل الحساب');
            onClose();
          },
        }
      : undefined;

  const displayIdentifier = user
    ? user.username ||
      (user.email.endsWith('@rounds.app')
        ? user.email.replace('@rounds.app', '')
        : user.email)
    : '';

  return (
    <EditSheet title={user ? 'تعديل المستخدم' : 'مستخدم جديد'} onClose={onClose} onSave={save} toggle={toggle}>
      <Field label="الاسم">
        <input value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} />
      </Field>
      {user ? (
        <div>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">اسم المستخدم</span>
          <p className="text-slate-600" dir="ltr">
            {displayIdentifier}
          </p>
        </div>
      ) : (
        <>
          <Field label="اسم المستخدم">
            <input
              type="text"
              dir="ltr"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="مثال: ali أو البريد"
              className={`${inputClass} text-left`}
            />
          </Field>
          <Field label="كلمة المرور">
            <input
              type="password"
              dir="ltr"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="6 أحرف على الأقل"
              className={`${inputClass} text-left`}
            />
          </Field>
        </>
      )}
      {!isSelf && user?.role !== 'admin' && (
        <div>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">الصلاحية</span>
          <Segmented value={role} onChange={setRole} options={ROLE_OPTIONS} />
        </div>
      )}
    </EditSheet>
  );
};

const BuildingSheet: React.FC<{
  building?: LocationItem;
  master: MasterData;
  onClose: () => void;
}> = ({ building, master, onClose }) => {
  const showToast = useToast();
  const [name, setName] = useState(building?.name ?? '');

  const save = async () => {
    if (!name.trim()) throw new Error('اكتب اسم المبنى.');
    if (building) {
      await master.updateBuilding(building.id, name.trim());
    } else {
      await master.addBuilding(name.trim());
    }
    showToast('تم الحفظ');
    onClose();
  };

  const toggle = building
    ? {
        label: building.active !== false ? 'تعطيل المبنى' : 'تفعيل المبنى',
        run: async () => {
          await master.updateLocation(building.id, { active: building.active === false });
          onClose();
        },
      }
    : undefined;

  return (
    <EditSheet title={building ? 'تعديل المبنى' : 'مبنى جديد'} onClose={onClose} onSave={save} toggle={toggle}>
      <Field label="اسم المبنى">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="مثال: المبنى الرئيسي"
          className={inputClass}
          autoFocus
        />
      </Field>
    </EditSheet>
  );
};

const DepartmentSheet: React.FC<{
  buildingId: string;
  department?: LocationItem;
  master: MasterData;
  onClose: () => void;
}> = ({ buildingId, department, master, onClose }) => {
  const showToast = useToast();
  const [name, setName] = useState(department?.name ?? '');
  const [departmentHeadName, setDepartmentHeadName] = useState(department?.departmentHeadName ?? '');

  const save = async () => {
    if (!name.trim()) throw new Error('اكتب اسم القسم.');
    if (department) {
      await master.updateDepartment(department.id, {
        name: name.trim(),
        departmentHeadName: departmentHeadName.trim() || null,
      });
    } else {
      await master.addDepartment(buildingId, name.trim(), departmentHeadName.trim() || undefined);
    }
    showToast('تم الحفظ');
    onClose();
  };

  const toggle = department
    ? {
        label: department.active !== false ? 'تعطيل القسم' : 'تفعيل القسم',
        run: async () => {
          await master.updateDepartment(department.id, { active: department.active === false });
          onClose();
        },
      }
    : undefined;

  return (
    <EditSheet title={department ? 'تعديل القسم' : 'قسم جديد'} onClose={onClose} onSave={save} toggle={toggle}>
      <Field label="اسم القسم">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="مثال: الطوارئ"
          className={inputClass}
          autoFocus
        />
      </Field>
      <Field label="اسم رئيس القسم (اختياري)">
        <input
          value={departmentHeadName}
          onChange={(e) => setDepartmentHeadName(e.target.value)}
          placeholder="مثال: د. أحمد محمد"
          className={inputClass}
        />
      </Field>
    </EditSheet>
  );
};

const CategorySheet: React.FC<{ category?: CategoryItem; master: MasterData; onClose: () => void }> = ({
  category,
  master,
  onClose,
}) => {
  const showToast = useToast();
  const [name, setName] = useState(category?.name ?? '');

  const save = async () => {
    if (!name.trim()) throw new Error('اكتب اسم التصنيف.');
    if (category) {
      await master.updateCategory(category.id, { name: name.trim() });
    } else {
      await master.addCategory({ name: name.trim(), sortOrder: master.categories.length + 1 });
    }
    showToast('تم الحفظ');
    onClose();
  };

  const toggle = category
    ? {
        label: category.active !== false ? 'تعطيل التصنيف' : 'تفعيل التصنيف',
        run: async () => {
          await master.updateCategory(category.id, { active: category.active === false });
          onClose();
        },
      }
    : undefined;

  return (
    <EditSheet title={category ? 'تعديل التصنيف' : 'تصنيف جديد'} onClose={onClose} onSave={save} toggle={toggle}>
      <Field label="اسم التصنيف">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="كهرباء" className={inputClass} />
      </Field>
    </EditSheet>
  );
};
