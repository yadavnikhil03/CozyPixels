import { Town } from './Town.jsx';

export default function Dawn({ children }) {
  return (
    <section className="dawn">
      <Town hour={6.7} from={5.2} />
      <div className="dawn__words">{children}</div>
    </section>
  );
}
