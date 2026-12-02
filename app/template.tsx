import PageTransition from '../src/frameworks/react/components/transitions/PageTransition';

/** Remounted on every navigation, which is what drives the route transition. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
