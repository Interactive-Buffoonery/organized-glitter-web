export const compressionProgressFor = (percentage: number) => ({
  percentage,
  status: percentage < 100 ? 'Compressing...' : 'Complete',
  currentStep:
    percentage < 50 ? 'Analyzing image...' : percentage < 90 ? 'Compressing...' : 'Finalizing...',
});

export type CompressionProgress = ReturnType<typeof compressionProgressFor>;
