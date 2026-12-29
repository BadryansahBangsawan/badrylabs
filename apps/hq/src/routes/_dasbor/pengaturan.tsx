import { createFileRoute } from '@tanstack/react-router'
import { PageTitle, pageHead } from '../../components/page-title'
import { ThemePicker } from '../../components/theme-picker'

export const Route = createFileRoute('/_dasbor/pengaturan')({
  head: pageHead('Pengaturan'),
  component: () => (
    <>
      <PageTitle>Pengaturan</PageTitle>
      <div className="wide px-5 pt-6 md:px-0">
        <ThemePicker />
      </div>
    </>
  ),
})
