import './loading.css';

export default function RallyLoading({
  car,
  course,
  preview = false,
  failed = false,
}: {
  car?: string;
  course?: string;
  preview?: boolean;
  failed?: boolean;
}) {
  return (
    <div className="rr-loading" data-preview={preview}>
      <div className="rr-load-card" role={failed ? 'alert' : 'status'} aria-atomic="true">
        <div className="rr-load-place">Entebbe &nbsp; / &nbsp; Uganda</div>
        <div className="rr-load-title">{car || 'Red Earth Rally'}</div>
        {failed ? (
          <>
            <div>The 3D scene couldn’t load.</div>
            <button onClick={() => window.location.reload()}>Reload game</button>
          </>
        ) : (
          <>
            <div>{course ? 'Preparing ' + course : car ? 'Loading car preview' : 'Opening garage'}</div>
            <div className="rr-load-track" aria-hidden="true" />
          </>
        )}
      </div>
    </div>
  );
}
