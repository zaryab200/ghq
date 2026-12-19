import { Outlet, Link } from 'react-router-dom';
import { Clock, XCircle, Mail } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

/** Operators can use station tools only after an administrator approves the account. */
export default function OperatorGate() {
  const { user } = useAuth();
  if (user.operator_status === 'approved') return <Outlet />;
  const rejected = user.operator_status === 'rejected';
  return (
    <div className="mx-auto max-w-xl py-12 text-center">
      <span className={`mx-auto grid h-16 w-16 place-items-center rounded-2xl ${rejected ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'}`}>
        {rejected ? <XCircle className="h-8 w-8" /> : <Clock className="h-8 w-8" />}
      </span>
      <h1 className="mt-6 text-2xl font-bold">{rejected ? 'Application not approved' : 'Your operator account is under review'}</h1>
      <p className="mt-3 text-slate-500">
        {rejected
          ? `An administrator declined the application for ${user.company_name}.${user.rejection_reason ? ` Reason: ${user.rejection_reason}` : ''}`
          : `Thanks for registering ${user.company_name}. An administrator will verify your business details. This page updates automatically once you're approved.`}
      </p>
      <div className="mt-6 flex justify-center gap-3">
        <Link to="/operator/profile" className="btn-outline">Edit business profile</Link>
        <Link to="/contact" className="btn-dark"><Mail className="h-4 w-4" /> Contact support</Link>
      </div>
    </div>
  );
}
