export { getInitialPatient } from './types';

export function formatPhoneNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let digits = String(phone).replace(/\D/g, '');
  if (!digits) return null;

  if (digits.length === 10 && digits.startsWith('5')) {
    return '90' + digits;
  } else if (digits.length === 11 && digits.startsWith('05')) {
    return '90' + digits.substring(1);
  }
  return digits;
}

export function getMessageText(patientName?: string, surgeon?: string | null): string {
  const surgeonUpper = (surgeon || '').toUpperCase().trim();
  let doctorTitle = "Dr. Fırat Yıldırım";

  if (surgeonUpper === 'FK' || surgeonUpper.includes('FUAT') || surgeonUpper.includes('KIZILAY')) {
    doctorTitle = "Doç. Dr. Fuat Kızılay'ın asistanı Dr. Fırat Yıldırım";
  } else if (surgeonUpper === 'MSK' || surgeonUpper.includes('MUSTAFA') || surgeonUpper.includes('KALEMCİ') || surgeonUpper.includes('KALEMCI')) {
    doctorTitle = "Doç. Dr. Mustafa Serdar Kalemci'nin asistanı Dr. Fırat Yıldırım";
  } else if (surgeonUpper) {
    doctorTitle = `${surgeonUpper} hocamızın asistanı Dr. Fırat Yıldırım`;
  }

  const pName = patientName ? patientName.trim() : 'Hasta';
  return `Merhaba Sayın ${pName}, ben Ege Üniversitesi Üroloji Anabilim Dalı'ndan ${doctorTitle}. Ameliyatınız sonrası kontrol ve takip durumunuz hakkında bilgi almak için iletişime geçiyorum. Müsait olduğunuzda dönüş yapabilirseniz sevinirim.`;
}

// Meta Official Universal WhatsApp Link (wa.me) - Opens WhatsApp / WhatsApp Business directly, no pre-filled message
export function getWhatsAppLink(phone: string | null | undefined, patientName?: string, surgeon?: string | null): string | null {
  const digits = formatPhoneNumber(phone);
  if (!digits) return null;
  return `https://wa.me/${digits}`;
}
