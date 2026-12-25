import { notify } from '@/lib/notifications';

import { useEffect } from 'react';
import { ManageListsLayout } from '@/components/manage-lists/ManageListsLayout';

import CompanyPageHeader from '@/components/company/CompanyPageHeader';
import CompanyTable from '@/components/company/CompanyTable';
import { useAllCompanies } from '@/hooks/queries/useCompanies';
import { useAppReady } from '@/hooks/useAppReady';

const CompanyList = () => {
  useAppReady();

  const { data: companies = [], isLoading: loading, error } = useAllCompanies();

  useEffect(() => {
    if (error) {
      notify({
        kind: 'error',
        title: 'Companies unavailable',
        description: 'Could not load companies',
      });
    }
  }, [error]);

  const handleCompanyAdded = () => {
    // React Query will automatically refetch when invalidated by the mutation
  };
  return (
    <ManageListsLayout>
      <CompanyPageHeader onCompanyAdded={handleCompanyAdded} />

      <div className="mt-6">
        <CompanyTable companies={companies} loading={loading} />
      </div>
    </ManageListsLayout>
  );
};

export default CompanyList;
