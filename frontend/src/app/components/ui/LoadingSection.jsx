import Skeleton from './Skeleton';

export default function LoadingSection({ label = 'Cargando sección…', ...props }) {
  return <Skeleton label={label} {...props} />;
}
