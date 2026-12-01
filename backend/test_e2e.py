import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request

BASE = "http://127.0.0.1:8011"


def req(method, path, body=None, user_id=None):
    headers = {"Content-Type": "application/json"}
    if user_id is not None:
        headers["x-user-id"] = str(user_id)
    data = json.dumps(body).encode("utf-8") if body is not None else None
    r = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(r, timeout=5) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8")
        return e.code, (json.loads(raw) if raw else None)


def main():
    backend_dir = os.path.dirname(os.path.abspath(__file__))
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8011"],
        cwd=backend_dir,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        for _ in range(30):
            try:
                req("GET", "/openapi.json")
                break
            except Exception:
                time.sleep(0.25)

        # 1. Faz 3: Proje olusturma & yetkisiz erisim kontrolu (Danisman=6, Arastirmaci=7)
        st, proj = req("POST", "/api/projects", {
            "title": "E2E Otomatik Test Projesi",
            "project_type": "BAP",
            "description": "Faz 7 uctan uca entegrasyon dogrulama testi"
        }, user_id=6)
        assert st == 201, f"Proje olusturulamadi: {st} {proj}"
        pid = proj["id"]

        st, _ = req("GET", f"/api/projects/{pid}", user_id=7)
        assert st == 403, f"Uye olmayan kullaniciya 403 donmeliydi, donen: {st}"
        print("[OK] 1. Proje olusturma ve RBAC yetki izolasyonu (403 kontrolu)")

        # 2. Faz 3: Davet gonderme ve kabul etme
        st, inv = req("POST", f"/api/projects/{pid}/invitations", {
            "invitee_email": "arastirmaci2@acadflow.edu.tr",
            "role": "researcher"
        }, user_id=6)
        assert st == 201, f"Davet gonderilemedi: {st} {inv}"

        st, resp_inv = req("POST", f"/api/invitations/{inv['id']}/respond", {"action": "accept"}, user_id=7)
        assert st == 200, f"Davet kabul edilemedi: {st} {resp_inv}"

        st, members = req("GET", f"/api/projects/{pid}/members", user_id=7)
        assert st == 200 and len(members) == 2, f"Uyelik dogrulanamadi: {st} {members}"
        print("[OK] 2. Proje daveti, kabul sureci ve N:M uyelik dogrulamasi")

        # 3. Faz 4: Ana gorev, alt gorev, kontrol listesi ve yorum
        st, t1 = req("POST", f"/api/projects/{pid}/tasks", {
            "title": "Veri Seti Hazirlama",
            "priority": "high",
            "assignee_id": 7
        }, user_id=6)
        assert st == 201, f"Gorev 1 hatasi: {st} {t1}"

        st, t2 = req("POST", f"/api/projects/{pid}/tasks", {
            "title": "Model Egitimi ve Degerlendirme",
            "priority": "medium",
            "assignee_id": 7
        }, user_id=6)
        assert st == 201, f"Gorev 2 hatasi: {st} {t2}"

        st, sub_t = req("POST", f"/api/projects/{pid}/tasks", {
            "title": "Alt Gorev: Hiperparametre Secimi",
            "parent_task_id": t2["id"],
            "assignee_id": 7
        }, user_id=7)
        assert st == 201, f"Alt gorev hatasi: {st} {sub_t}"

        st, chk = req("POST", f"/api/tasks/{t1['id']}/checklist", {"content": "Veri temizligi yapildi"}, user_id=7)
        assert st == 201
        st, _ = req("PATCH", f"/api/checklist/{chk['id']}", {"is_completed": True}, user_id=7)
        assert st == 200
        st, _ = req("POST", f"/api/tasks/{t1['id']}/comments", {"content": "Veri seti hazir."}, user_id=7)
        assert st == 201
        print("[OK] 3. Hiyerarsik alt gorev, kontrol listesi ve yorum akisi")

        # 4. Faz 4: Bagimlilik ve DFS dongusel bagimlilik engelleme
        st, dep = req("POST", f"/api/tasks/{t2['id']}/dependencies", {"depends_on_task_id": t1["id"]}, user_id=6)
        assert st == 201, f"Bagimlilik eklenemedi: {st} {dep}"

        st, cyc = req("POST", f"/api/tasks/{t1['id']}/dependencies", {"depends_on_task_id": t2["id"]}, user_id=6)
        assert st == 400, f"DFS dongusel bagimliligi engellemeliydi: {st} {cyc}"
        print("[OK] 4. Gorev bagimliligi ve DFS dongusel bagimlilik korumasi (400 kontrolu)")

        # 5. Faz 4: Gorev durum gecisi (todo -> in_progress -> in_review -> approved) ve Kanban
        assert req("PATCH", f"/api/tasks/{t1['id']}/status", {"status": "in_progress"}, user_id=7)[0] == 200
        assert req("PATCH", f"/api/tasks/{t1['id']}/status", {"status": "in_review"}, user_id=7)[0] == 200
        assert req("PATCH", f"/api/tasks/{t1['id']}/status", {"status": "approved"}, user_id=6)[0] == 200
        st, kb = req("GET", f"/api/projects/{pid}/kanban", user_id=7)
        assert st == 200 and "todo" in kb and "approved" in kb

        # 6. Faz 5: Surumlu Teslim, Durum/Yetki Kontrolleri, Eski Surum Korumasi ve Review
        st, _ = req("POST", f"/api/tasks/{t1['id']}/submissions", {
            "content_url": "https://acadflow.edu.tr/gecersiz.pdf"
        }, user_id=7)
        assert st == 400, f"Approved goreve teslim engellenmeliydi: {st}"

        assert req("PATCH", f"/api/tasks/{t2['id']}/status", {"status": "in_progress"}, user_id=7)[0] == 200

        st, sub1 = req("POST", f"/api/tasks/{t2['id']}/submissions", {
            "content_url": "https://acadflow.edu.tr/e2e-v1.pdf",
            "notes": "Ilk surum teslimi"
        }, user_id=7)
        assert st == 201 and sub1["version"] == 1, f"v1 teslim hatasi: {st} {sub1}"

        st, _ = req("POST", f"/api/submissions/{sub1['id']}/reviews", {
            "decision": "approved",
            "score": 92
        }, user_id=7)
        assert st == 403, f"Arastirmaci kendi teslimini onaylayamamali: {st}"

        st, _ = req("POST", f"/api/submissions/{sub1['id']}/reviews", {
            "decision": "revision_requested",
            "feedback": "Grafikler guncellenmeli."
        }, user_id=6)
        assert st == 201

        st, sub2 = req("POST", f"/api/tasks/{t2['id']}/submissions", {
            "content_url": "https://acadflow.edu.tr/e2e-v2.pdf",
            "notes": "Revize surum teslimi"
        }, user_id=7)
        assert st == 201 and sub2["version"] == 2, f"v2 teslim hatasi: {st} {sub2}"

        st, _ = req("POST", f"/api/submissions/{sub1['id']}/reviews", {
            "decision": "approved",
            "score": 100
        }, user_id=6)
        assert st == 400, f"Eski surume (v1) karar verilmesi engellenmeliydi: {st}"

        st, rev = req("POST", f"/api/submissions/{sub2['id']}/reviews", {
            "decision": "approved",
            "score": 92,
            "feedback": "Tum kriterler eksiksiz karsilandi."
        }, user_id=6)
        assert st == 201 and rev["score"] == 92
        print("[OK] 6. Surumlu teslim (v1/v2), eski surum korumasi ve puanli danisman onayi")

        # 7. Faz 5: Toplanti planlama ve tutanak guncelleme
        st, mt = req("POST", f"/api/projects/{pid}/meetings", {
            "title": "E2E Degerlendirme Toplantisi",
            "agenda": "Entegrasyon sonuclari",
            "scheduled_at": "2026-12-03T10:00:00"
        }, user_id=6)
        assert st == 201
        st, mt_upd = req("PATCH", f"/api/meetings/{mt['id']}", {
            "notes": "Tum E2E testleri basariyla tamamlandi."
        }, user_id=6)
        assert st == 200
        print("[OK] 7. Toplanti olusturma ve tutanak guncelleme")
        print("\n=== TUM UCTAN UCA (E2E) TESTLER BASARIYLA GECTI ===")
    finally:
        proc.terminate()
        proc.wait(timeout=5)


if __name__ == "__main__":
    main()
