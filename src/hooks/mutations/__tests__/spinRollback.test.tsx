import { act, createTestQueryClient, expect, it, renderHookWithProviders } from '@/test-utils';
import { randomizerQueryKeys } from '@/hooks/queries/useSpinHistory';
import { useCreateSpin } from '../useCreateSpin';

it('removes a rejected first spin before history has loaded', async () => {
  const queryClient = createTestQueryClient();
  const { result } = renderHookWithProviders(useCreateSpin, { queryClient });
  const user = 'localuser000001';
  await act(async () => {
    await expect(
      result.current.mutateAsync({
        user,
        project: 'invalid',
        project_title: 'Forest',
        selected_projects: ['invalid'],
      })
    ).rejects.toThrow();
  });
  expect(queryClient.getQueryData(randomizerQueryKeys.history(user))).toBeUndefined();
});
