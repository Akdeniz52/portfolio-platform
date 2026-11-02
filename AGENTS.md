# Çalışma kuralları

1. Token tasarrufu için yalnızca görevle ilgili dosyaları incele.
2. Gereksiz proje taramasından ve tekrar eden dosya okumalarından kaçın.
3. İstenmeyen refactoring veya ek özellik geliştirme.
4. Önce ilgili testleri çalıştır; gerekirse kapsamı genişlet.
5. Gereksiz alt ajan kullanma ve uzun terminal çıktısı oluşturma.
6. Yanıtları kısa tut: yapılan değişiklikler, dosyalar ve test sonuçları.
7. Kod doğruluğundan, güvenlikten ve gerekli kontrollerden ödün verme.

## Yerel Git

- İş başında status, diff ve son commit'i incele; mevcut çalışmayı koru.
- Doğrulanmış, bağımsız işleri anlamlı yerel Conventional Commit'lerle kaydet; ilk baseline geçmiş fazları tamamlanmış gibi göstermesin.
- Her commit öncesi ilgili testleri, staged dosyaları/diff'i ve gizli bilgi taramasını kontrol et; özel env, kimlik bilgileri ve yedekleri commit etme.
- Güvenli yazar kimliği yoksa commit için kullanıcıya sor; kişisel e-posta uydurma/kullanma, global Git ayarlarını değiştirme.
- Remote ekleme/değiştirme, push, deployment, history rewrite, reset --hard veya destructive clean yapma.
- Faz sonunda commit hash'ini, gerçek çalışma ağacı durumunu ve eksikleri bildir; sonraki faz için açık onay bekle.
