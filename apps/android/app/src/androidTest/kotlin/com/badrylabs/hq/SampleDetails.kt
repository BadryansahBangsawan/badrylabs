package com.badrylabs.hq

import com.badrylabs.hq.api.AppDetails
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.OpsEventsPage
import com.badrylabs.hq.api.OpsMetric
import com.badrylabs.hq.api.OpsOrganization
import com.badrylabs.hq.api.OpsOrganizationDetail
import com.badrylabs.hq.api.OpsSection

/** The details of the drawings `design/dasbor/rincian-*`. Every name in it is invented. */
object SampleDetails {
    private val CLOCK_IN = listOf(22, 24, 25, 23, 20, 9, 0, 24, 26, 27, 25, 22, 11, 0, 27, 26, 28, 27, 24, 12, 0, 28, 29, 27, 20, 0, 10, 0, 29, 31)
    private val RARE = List(30) { if (it % 9 == 4) 1 else 0 }

    private fun metric(key: String, label: String, value: Double?, series: List<Int>? = null, unit: OpsMetric.Unit = OpsMetric.Unit.count) =
        OpsMetric(key, label, value, unit, series?.mapIndexed { i, count -> OpsMetric.Day(Sample.day(29 - i), count.toDouble()) })

    private fun metric(key: String, label: String, value: Int, series: List<Int>? = null) = metric(key, label, value.toDouble(), series)

    private fun attendance(clock: List<Int>, vararg more: OpsMetric) = OpsSection(
        "attendance", "Absensi",
        listOf(
            metric("clock_in", "Absen masuk hari ini", clock.last(), clock),
            metric("clock_out", "Absen pulang hari ini", 12, clock.map { maxOf(0, it - 2) }),
            metric("sent_late", "Absen terkirim belakangan, 30 hari", 1, RARE),
            metric("corrections", "Koreksi absen, 30 hari", 4, RARE),
        ) + more,
    )

    private fun work() = listOf(
        attendance(CLOCK_IN, metric("stopped_7d", "Usaha berhenti absen 7 hari", 2)),
        OpsSection(
            "features", "Fitur yang dipakai, 30 hari",
            listOf(metric("kasbon", "Kasbon", 14), metric("jobs", "Pekerjaan", 11), metric("payroll", "Gajian", 9), metric("transactions", "Transaksi", 5), metric("mcp", "MCP", 2)),
        ),
        OpsSection("health", "Kesehatan usaha", listOf(metric("setup_incomplete", "Setup", 9), metric("new_without_attendance", "Baru", 6), metric("quiet_14d", "Sepi", 4))),
    )

    private fun family() = listOf(
        OpsSection(
            "family", "Keluarga",
            listOf(
                metric("groups", "Grup keluarga aktif", 8, List(30) { it * 8 / 28 }),
                metric("membersAverage", "Rata-rata anggota per grup", 3.1),
                metric("invitesCreated", "Undangan dibuat", 14, RARE),
                metric("invitesAccepted", "Bergabung", 9, RARE),
                metric("invitesExpired", "Kedaluwarsa", 3, RARE),
            ),
        ),
        OpsSection("features", "Fitur", listOf(metric("sharedWalletPeople", "Dompet", 17), metric("sharedGoalPeople", "Target", 6))),
        OpsSection("retention", "Kembali lagi", listOf("day1" to 62.0, "day7" to 38.0, "day30" to null).map { (key, value) -> metric(key, key, value, unit = OpsMetric.Unit.percent) }),
        OpsSection("devices", "Perangkat", listOf(metric("signedIn", "Masuk", 42), metric("perAccount", "Per akun", 1.2), metric("appVersion_1_1_0", "1.1.0", 31), metric("appVersion_1_0_4", "1.0.4", 11))),
    )

    private fun repo() = AppDetails.Repo(
        "https://github.com/contoh/pairdraw", Sample.ago(60), 63, 12,
        CLOCK_IN.mapIndexed { i, count -> AppDetails.Repo.Day(Sample.day(29 - i), if (i < 3) null else count / 3L) },
        2041, 5,
        listOf("0.22.5" to 412L, "0.22.4" to 268L, "0.22.0" to 341L, "0.21.3" to 187L).map { AppDetails.Repo.Version(it.first, it.second) },
        listOf(AppDetails.Counted("Mac, Apple Silicon", 297), AppDetails.Counted("Windows", 84), AppDetails.Counted("Linux", 31)),
        182, 41,
        listOf(AppDetails.Counted("github.com", 118), AppDetails.Counted("Google", 41), AppDetails.Counted("badrylabs.com", 23)),
        AppDetails.Repo.Issues(7, 2, 1),
    )

    fun all(): Map<AppSlug, AppDetails> = AppSlug.entries.associateWith { slug ->
        val sections = when (slug) {
            AppSlug.catatkerja -> work()
            AppSlug.catatsaldo -> family()
            else -> null
        }
        val known = slug != AppSlug.awet && slug != AppSlug.catatberkas
        AppDetails(slug, Sample.ago(1), sections, false, if (slug == AppSlug.pairdraw) repo() else null, if (known) AppDetails.SiteVisits(240, 96, 38) else AppDetails.SiteVisits(0, 0, 0))
    }

    fun of(row: OpsOrganization, limits: OpsOrganizationDetail.Limits?) = OpsOrganizationDetail(
        row.id, row.name, row.ownerName, row.employees, row.branches, row.status, row.createdAt, row.lastActiveAt, row.activity, limits,
        listOf(
            attendance(CLOCK_IN.map { it / 5 }, metric("days_since_attendance", "Hari sejak absen terakhir", 0)),
            OpsSection(
                "features", "Fitur yang dipakai, 30 hari",
                listOf(metric("kasbon", "Kasbon", 4), metric("jobs", "Pekerjaan", 25), metric("payroll", "Gajian", 1), metric("transactions", "Transaksi", 0), metric("mcp", "MCP", 0)),
            ),
        ),
        listOf(
            OpsOrganizationDetail.Step("branch_location", "Lokasi cabang diisi", true),
            OpsOrganizationDetail.Step("employees", "Karyawan ditambahkan", true),
            OpsOrganizationDetail.Step("employee_logins", "Karyawan punya akun masuk", false),
        ),
        12_000_000, emptyList(),
    )

    fun events(): List<OpsEventsPage.Event> = listOf(
        Triple(30L, "Rina Lestari", "Mengoreksi absen"), Triple(90L, "Rina Lestari", "Menyetujui kasbon"), Triple(150L, "Dimas Pratama", "Menolak pekerjaan"),
        Triple(1500L, "Rina Lestari", "Mencairkan kasbon"), Triple(1600L, "Dimas Pratama", "Mengubah ongkos pekerjaan"), Triple(3000L, "", "Menandai telat sudah dicek"),
    ).plus(List(38) { Triple(4500L + it * 300, "Rina Lestari", "Menambah karyawan") })
        .mapIndexed { i, (minutes, who, label) -> OpsEventsPage.Event("k$i", Sample.ago(minutes), who, label) }
}
