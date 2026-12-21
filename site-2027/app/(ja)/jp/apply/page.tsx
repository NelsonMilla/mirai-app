import { ApplicationPage, applicationMetadata } from '@/components/application/ApplicationPage';

export const metadata = applicationMetadata('ja');

export default function ApplyJa() {
  return <ApplicationPage locale="ja" />;
}
