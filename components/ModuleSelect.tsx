import { COURSE_LIST, localModule } from '@/lib/courses';
import { MODULES } from '@/lib/content';

// Выбор модуля в формах тренера: модули сгруппированы по курсам.
export function ModuleSelect({ value, name = 'module' }: { value?: number; name?: string }) {
  return (
    <select name={name} defaultValue={String(value ?? 1)}>
      {COURSE_LIST.map((c) => (
        <optgroup key={c.id} label={c.title}>
          {c.modules.map((m) => (
            <option key={m} value={m}>{c.short} · модуль {localModule(m)}{MODULES[m] ? `: ${MODULES[m].name.replace(/^Модуль \d+\.\s*/, '')}` : ''}</option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
