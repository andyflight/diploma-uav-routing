import './common.css';

export function Spinner() {
  return (
    <div className="spinner-overlay">
      <div className="spinner" />
    </div>
  );
}

export function ErrorMessage({ message }: { message: string }) {
  return <div className="error-message">{message}</div>;
}

export function WarningMessage({ message }: { message: string }) {
  return <div className="warning-message">{message}</div>;
}

