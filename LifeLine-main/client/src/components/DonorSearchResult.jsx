export default function DonorSearchResult({ bloodGroup, city, area, children }) {
  return (
    <article className="donor-result p-3">
      <div className="d-flex align-items-center gap-3">
        <span className="donor-result-group flex-shrink-0">
          <span className="visually-hidden">Blood group </span>{bloodGroup}
        </span>
        <div className="text-break">
          <h3 className="h6 mb-1">{area}</h3>
          <p className="text-secondary small mb-0">{city}</p>
        </div>
      </div>
      {children && <div className="mt-3">{children}</div>}
    </article>
  );
}
