import { ApplicationPage, applicationMetadata } from '@/components/application/ApplicationPage';

export const metadata = applicationMetadata('en');

export default function Apply() {
  return <ApplicationPage locale="en" />;
}
