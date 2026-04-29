import { useLiveData } from './useLiveData';

export default function useSensorData() {
  const { history, current, alerts } = useLiveData();
  return { history, current, alerts };
}
