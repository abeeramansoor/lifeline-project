import { Link } from 'react-router';
import { adminSections } from '../routes/adminSections.js';

export default function AdminDashboardPage() {
  return (
    <>
      <header className="noticeboard-header mb-4">
        <h1 className="mb-0">Admin dashboard</h1>
      </header>
      <div className="row g-3">
        {adminSections.map(({ path, title, description, action }) => (
          <section className="col-md-6 col-xl-4" key={path}>
            <div className="account-section h-100 d-flex flex-column align-items-start">
              <h2 className="h5">{title}</h2>
              <p>{description}</p>
              <Link className="btn btn-outline-danger mt-auto" to={path}>{action}</Link>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
