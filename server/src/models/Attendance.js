const { supabase } = require('../config/database');

class Attendance {
  static async findSessionById(sessionId) {
    const { data, error } = await supabase
      .from('attendance_sessions')
      .select('id, program_id, attendance_date, class_group, period, list_type, created_by, created_at, creator:users!created_by(full_name)')
      .eq('id', sessionId)
      .maybeSingle();

    if (error) {
      throw error;
    }

    return data || null;
  }

  static async findSession({ programId, attendanceDate, classGroup, period, listType = 'sos' }) {
    const { data, error } = await supabase
      .from('attendance_sessions')
      .select('id, program_id, attendance_date, class_group, period, list_type, created_by, created_at, creator:users!created_by(full_name)')
      .eq('program_id', programId)
      .eq('attendance_date', attendanceDate)
      .eq('class_group', classGroup || '')
      .eq('period', period || '')
      .eq('list_type', listType)
      .maybeSingle();

    if (error) {
      throw error;
    }

    return data || null;
  }

  static async createSession({ programId, attendanceDate, classGroup, period, createdBy, listType = 'sos' }) {
    const { data, error } = await supabase
      .from('attendance_sessions')
      .insert({
        program_id: programId,
        attendance_date: attendanceDate,
        class_group: classGroup || '',
        period: period || '',
        list_type: listType,
        created_by: createdBy,
      })
      .select('id, program_id, attendance_date, class_group, period, list_type, created_by, created_at')
      .single();

    if (error) {
      throw error;
    }

    return data;
  }

  static async getOrCreateSession({ programId, attendanceDate, classGroup, period, createdBy, listType = 'sos' }) {
    const existing = await this.findSession({ programId, attendanceDate, classGroup, period, listType });
    if (existing) {
      return existing;
    }

    return this.createSession({ programId, attendanceDate, classGroup, period, createdBy, listType });
  }

  // Atualiza apenas as pessoas enviadas, preservando quem já mudou de grupo.
  static async saveRecords({ sessionId, records }) {
    if (!records.length) {
      return [];
    }

    const payload = records.map((record) => ({
      session_id: sessionId,
      student_id: record.student_id,
      status: record.status,
      note: record.note || null,
    }));

    const { data, error } = await supabase
      .from('attendance_records')
      .upsert(payload, { onConflict: 'session_id,student_id' })
      .select('session_id, student_id, status, note, created_at');

    if (error) {
      throw error;
    }

    return data || [];
  }

  static async listRecords(sessionId) {
    const { data, error } = await supabase
      .from('attendance_records')
      .select('session_id, student_id, status, note, created_at')
      .eq('session_id', sessionId);

    if (error) {
      throw error;
    }

    return data || [];
  }

  static async getSessionDetail(sessionId) {
    const session = await this.findSessionById(sessionId);
    if (!session) {
      return null;
    }

    const records = await this.listRecords(sessionId);
    const studentIds = [...new Set(records.map((record) => record.student_id).filter(Boolean))];

    let studentsById = new Map();
    if (studentIds.length > 0) {
      const { data: students, error } = await supabase
        .from('students')
        .select('id, full_name, nis_user, enrollment_code, class_group')
        .in('id', studentIds);

      if (error) {
        throw error;
      }

      studentsById = new Map((students || []).map((student) => [student.id, student]));
    }

    const mergedRecords = records.map((record) => ({
      ...record,
      student: studentsById.get(record.student_id) || null,
    }));

    return { session, records: mergedRecords };
  }

  static async listSessions({ programId, attendanceDate, classGroup, period, listType } = {}) {
    // Contar no banco evita enviar todos os IDs na URL e truncar registros de presença.
    let query = supabase
      .from('attendance_sessions')
      .select(`
        id, program_id, attendance_date, class_group, period, list_type, created_by, created_at,
        creator:users!created_by(full_name),
        presentes:attendance_records(count), ausentes:attendance_records(count)
      `)
      .eq('presentes.status', 'present')
      .eq('ausentes.status', 'absent')
      .order('attendance_date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id');

    if (programId) {
      query = query.eq('program_id', programId);
    }

    if (attendanceDate) {
      query = query.eq('attendance_date', attendanceDate);
    }

    if (classGroup !== undefined && classGroup !== null && classGroup !== '') {
      query = query.eq('class_group', classGroup);
    } else if (classGroup === '') {
      query = query.eq('class_group', '');
    }

    if (period !== undefined) {
      query = query.eq('period', period || '');
    }

    if (listType) {
      query = query.eq('list_type', listType);
    }

    const sessions = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await query.range(offset, offset + pageSize - 1);
      if (error) throw error;
      for (const { presentes, ausentes, ...session } of data) {
        sessions.push({
          ...session,
          present_count: presentes[0].count,
          absent_count: ausentes[0].count,
        });
      }
      if (data.length < pageSize) return sessions;
    }
  }

  static async getBulkSessionDetails({ programId, attendanceDate, startDate, endDate, classGroup, period, listType }) {
    let query = supabase
      .from('attendance_sessions')
      .select('id, program_id, attendance_date, class_group, period, list_type, created_by, created_at, creator:users!created_by(full_name)');

    if (programId) {
      query = query.eq('program_id', programId);
    }

    if (attendanceDate) {
      query = query.eq('attendance_date', attendanceDate);
    }

    if (startDate) {
      query = query.gte('attendance_date', startDate);
    }

    if (endDate) {
      query = query.lte('attendance_date', endDate);
    }

    if (classGroup !== undefined && classGroup !== null && classGroup !== '') {
      query = query.eq('class_group', classGroup);
    } else if (classGroup === '') {
      query = query.eq('class_group', '');
    }

    if (period !== undefined && period !== null && period !== '') {
      query = query.eq('period', period);
    }

    if (listType) {
      query = query.eq('list_type', listType);
    }

    const { data: sessions, error: sessionsError } = await query;
    if (sessionsError) {
      throw sessionsError;
    }

    if (!sessions || sessions.length === 0) {
      return [];
    }

    const sessionIds = sessions.map((s) => s.id).filter(Boolean);
    if (sessionIds.length === 0) {
      return sessions.map((session) => ({ session, records: [] }));
    }

    const { data: records, error: recordsError } = await supabase
      .from('attendance_records')
      .select('session_id, student_id, status, note, created_at')
      .in('session_id', sessionIds);

    if (recordsError) {
      throw recordsError;
    }

    const studentIds = [...new Set((records || []).map((record) => record.student_id).filter(Boolean))];
    let studentsById = new Map();
    if (studentIds.length > 0) {
      const { data: students, error: studentsError } = await supabase
        .from('students')
        .select('id, full_name, nis_user, enrollment_code, class_group')
        .in('id', studentIds);

      if (studentsError) {
        throw studentsError;
      }
      studentsById = new Map((students || []).map((student) => [student.id, student]));
    }

    const recordsBySession = new Map();
    (records || []).forEach((record) => {
      const merged = {
        ...record,
        student: studentsById.get(record.student_id) || null,
      };
      if (!recordsBySession.has(record.session_id)) {
        recordsBySession.set(record.session_id, []);
      }
      recordsBySession.get(record.session_id).push(merged);
    });

    return sessions.map((session) => ({
      session,
      records: recordsBySession.get(session.id) || [],
    }));
  }
}

module.exports = Attendance;
