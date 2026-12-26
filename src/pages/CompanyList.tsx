import { notify } from '@/lib/notifications';

import { useEffect } from 'react';
import { ManageListHeader, ManageListsLayout } from '@/components/manage-lists/ManageListsLayout';

import AddCompanyDialog from '@/components/company/AddCompanyDialog';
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

  return (
    <ManageListsLayout>
      <ManageListHeader title="Companies" action={<AddCompanyDialog />} />

      <div className="mt-6">
        <CompanyTable companies={companies} loading={loading} />
      </div>
    </ManageListsLayout>
  );
};

export default CompanyList;
