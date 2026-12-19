import Link from '@components/Coaching/Link';
import { usePathname } from '../../../coaching/navigation';

const SECTIONS = [
  ['attendance', 'Attendance'],
  ['syllabus', 'Syllabus'],
  ['tests', 'Tests and marks'],
  ['remarks', 'Remarks'],
];

// Links between a batch's teaching screens, so a teacher never has to go back to the batch page first.
export default function BatchNav({ batchId }) {
  const path = usePathname();
  const base = `/teaching/batches/${batchId}`;
  return (
    <nav aria-label="Batch sections" className="mb-5 mt-3 flex w-fit max-w-full overflow-x-auto rounded-md border border-disabled bg-white">
      {SECTIONS.map(([key, label]) => {
        const active = path.startsWith(`${base}/${key}`);
        return (
          <Link
            key={key}
            href={`${base}/${key}`}
            aria-current={active ? 'page' : undefined}
            className={`-ml-px whitespace-nowrap border-l border-disabled px-4 py-2.5 text-sm font-semibold transition-colors first:ml-0 first:border-l-0 ${active ? 'bg-primary-8 text-primary shadow-[inset_0_-2px_0_#1254FF]' : 'text-muted hover:bg-hotlightgreen hover:text-black'}`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
