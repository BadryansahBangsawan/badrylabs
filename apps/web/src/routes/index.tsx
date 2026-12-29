import { samples } from '@badrylabs/contract/samples'
import { createFileRoute } from '@tanstack/react-router'
import { Rest } from '~/scenes/rest'

export const Route = createFileRoute('/')({
  component: () => <Rest snapshot={samples.publishSite.normal} lang="id" />,
})
