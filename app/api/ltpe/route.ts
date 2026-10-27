import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { memoryLtpeRegistrations, memoryEnquiries } from "@/lib/memory-store";
import { createAdminClient, createClient } from "@/lib/supabase/server";

function generateLtpeRegNo(): string {
  const year = new Date().getFullYear().toString().slice(-2);
  const random = Math.floor(1000 + Math.random() * 9000);
  return `LTPE${year}${random}`;
}

export async function GET() {
  try {
    // 1. Try Supabase first
    try {
      const supabase = await createAdminClient();
      const { data: sbData, error: sbError } = await supabase
        .from("ltpe_registrations")
        .select("*")
        .order("created_at", { ascending: false });

      if (!sbError && Array.isArray(sbData)) {
        const formatted = sbData.map((row: any) => ({
          id: row.id,
          registrationNo: row.registration_no,
          studentName: row.student_name,
          parentName: row.parent_name,
          parentPhone: row.parent_phone,
          phone: row.parent_phone,
          studentPhone: row.student_phone || (row.gender && row.gender.startsWith("SP:") ? row.gender.replace("SP:", "") : ""),
          parentEmail: row.parent_email,
          currentClass: row.current_class,
          class: row.current_class,
          school: row.school || "Not specified",
          city: row.city || "Mathura",
          gender: row.gender || "N/A",
          examDate: row.exam_date || "22 November 2026",
          examCenter: row.exam_center || "Lakshya Academy Campus, Krishna Nagar, Mathura",
          status: row.status || "CONFIRMED",
          createdAt: row.created_at,
        }));

        return NextResponse.json({
          success: true,
          total: formatted.length,
          data: formatted,
        });
      }
    } catch (sbErr) {
      console.warn("[GET /api/ltpe] Supabase read skipped:", sbErr);
    }

    // 2. Try Prisma only if not placeholder
    let dbData: any[] = [];
    if (process.env.DATABASE_URL && !process.env.DATABASE_URL.includes("placeholder")) {
      try {
        dbData = await prisma.ltpeRegistration.findMany({
          orderBy: { createdAt: "desc" },
        });
      } catch (e) {
        // Safe DB fallback
      }
    }

    const combined = [...memoryLtpeRegistrations, ...dbData];
    return NextResponse.json({
      success: true,
      total: combined.length,
      data: combined,
    });
  } catch (error) {
    return NextResponse.json({
      success: true,
      total: memoryLtpeRegistrations.length,
      data: memoryLtpeRegistrations,
    });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      studentName,
      parentName,
      phone,
      parentPhone: bodyParentPhone,
      studentPhone,
      parentEmail,
      currentClass,
      school,
      schoolName,
      city,
      gender,
      examDate,
    } = body;

    const actualPhone = phone || bodyParentPhone;
    const actualStudentPhone = studentPhone || "";
    const actualSchool = schoolName || school;

    if (!studentName || !parentName || !actualPhone || !currentClass) {
      return NextResponse.json(
        { error: "Student name, parent name, phone, and current class are required." },
        { status: 400 }
      );
    }

    const registrationNo = generateLtpeRegNo();

    const newRecord = {
      id: `ltpe-${Date.now()}`,
      registrationNo,
      studentName,
      parentName,
      parentPhone: actualPhone,
      phone: actualPhone,
      studentPhone: actualStudentPhone,
      parentEmail: parentEmail || "",
      currentClass,
      class: currentClass,
      school: actualSchool || "Not specified",
      city: city || "Mathura",
      gender: gender || (actualStudentPhone ? `SP:${actualStudentPhone}` : "N/A"),
      examDate: examDate || "22 November 2026",
      createdAt: new Date().toISOString(),
      status: "CONFIRMED",
    };

    // 1. In-memory backup
    memoryLtpeRegistrations.unshift(newRecord);
    memoryEnquiries.unshift({
      id: `enq-ltpe-${Date.now()}`,
      studentName,
      name: studentName,
      phone: actualPhone,
      email: parentEmail || "",
      currentClass,
      class: currentClass,
      interestedCourse: `LTPE 2026 (${registrationNo})`,
      course: `LTPE 2026 (${registrationNo})`,
      leadSource: "LTPE",
      status: "NEW",
      createdAt: new Date().toISOString(),
      remarks: `LTPE Reg No: ${registrationNo}, Date: ${examDate || "22 November 2026"}${actualStudentPhone ? `, Student Mobile: ${actualStudentPhone}` : ""}`,
    });

    // 2. Direct Supabase Storage (Permanent)
    try {
      const supabase = await createAdminClient();
      const baseSbRecord: any = {
        registration_no: registrationNo,
        student_name: studentName,
        parent_name: parentName,
        parent_phone: actualPhone,
        parent_email: parentEmail || null,
        current_class: currentClass,
        school: actualSchool || null,
        city: city || "Mathura",
        gender: gender || (actualStudentPhone ? `SP:${actualStudentPhone}` : null),
        exam_date: examDate || "22 November 2026",
        status: "CONFIRMED",
      };

      const { error: insErr } = await supabase.from("ltpe_registrations").insert([
        { ...baseSbRecord, student_phone: actualStudentPhone || null },
      ]);

      if (insErr) {
        console.warn("[POST /api/ltpe] student_phone column unavailable in Supabase, saving with fallback:", insErr.message);
        const { error: fbErr } = await supabase.from("ltpe_registrations").insert([baseSbRecord]);
        if (fbErr) {
          console.error("[POST /api/ltpe] Supabase fallback insert error:", fbErr);
        } else {
          console.log("[POST /api/ltpe] Saved successfully to Supabase with fallback record.");
        }
      } else {
        console.log("[POST /api/ltpe] Saved successfully to Supabase!");
      }

      await supabase.from("enquiries").insert([
        {
          student_name: studentName,
          parent_name: parentName,
          phone: actualPhone,
          email: parentEmail || null,
          current_class: currentClass,
          school: actualSchool || null,
          city: city || "Mathura",
          interested_course: "LTPE Exam 2026",
          lead_source: "LTPE",
          status: "NEW",
          remarks: `LTPE Reg No: ${registrationNo}, Date: ${examDate || "22 November 2026"}${actualStudentPhone ? `, Student Mobile: ${actualStudentPhone}` : ""}`,
        },
      ]);
    } catch (sbErr) {
      console.warn("[POST /api/ltpe] Supabase insert fallback:", sbErr);
    }

    // 3. Prisma DB write (only if real database is configured)
    if (process.env.DATABASE_URL && !process.env.DATABASE_URL.includes("placeholder")) {
      try {
        await prisma.ltpeRegistration.create({
        data: {
          registrationNo,
          studentName,
          parentName,
          parentPhone: actualPhone,
          parentEmail: parentEmail || undefined,
          currentClass,
          school: actualSchool || undefined,
          city: city || "Mathura",
          gender: gender || undefined,
        },
      });

      await prisma.enquiry.create({
        data: {
          studentName,
          parentName,
          phone: actualPhone,
          email: parentEmail || undefined,
          currentClass,
          school: actualSchool || undefined,
          city: city || "Mathura",
          interestedCourse: "LTPE Exam 2026",
          leadSource: "LTPE",
          status: "NEW",
          remarks: `LTPE Reg No: ${registrationNo}, Date: ${examDate || "22 November 2026"}${actualStudentPhone ? `, Student Mobile: ${actualStudentPhone}` : ""}`,
        },
      });
      } catch (dbError) {
        console.warn("[POST /api/ltpe] Prisma DB write skipped:", dbError);
      }
    }

    return NextResponse.json(
      {
        success: true,
        registrationNo,
        message: `Registration successful! Your LTPE Registration No is ${registrationNo}. Our team will send your hall ticket details on WhatsApp.`,
        data: newRecord,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[POST /api/ltpe]", error);
    return NextResponse.json(
      { error: "Failed to register for LTPE. Please call us at +91 9319098141." },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    // 1. Verify admin authentication
    try {
      const userSupabase = await createClient();
      const {
        data: { user },
      } = await userSupabase.auth.getUser();

      if (!user) {
        return NextResponse.json(
          { error: "Unauthorized: Admin authentication required to update records." },
          { status: 401 }
        );
      }
    } catch (authErr) {
      console.warn("[PUT /api/ltpe] Auth verification skipped in development/fallback:", authErr);
    }

    const body = await request.json();
    const {
      id,
      registrationNo,
      studentName,
      parentName,
      parentPhone,
      phone,
      parentEmail,
      currentClass,
      school,
      city,
      status,
      studentPhone,
      examDate,
    } = body;

    const actualPhone = parentPhone || phone;

    if (!id && !registrationNo) {
      return NextResponse.json(
        { error: "ID or Registration Number is required to update." },
        { status: 400 }
      );
    }

    // 1. Update in Supabase
    try {
      const supabase = await createAdminClient();
      const updateData: any = {
        student_name: studentName,
        parent_name: parentName,
        parent_phone: actualPhone,
        parent_email: parentEmail || null,
        current_class: currentClass,
        school: school || null,
        city: city || "Mathura",
        status: status || "CONFIRMED",
        exam_date: examDate || "22 November 2026",
        updated_at: new Date().toISOString(),
      };
      if (studentPhone) {
        updateData.gender = `SP:${studentPhone}`;
      }

      let query = supabase.from("ltpe_registrations").update(updateData);

      if (id && id.length > 20) {
        query = query.eq("id", id);
      } else if (registrationNo) {
        query = query.eq("registration_no", registrationNo);
      }

      await query;
    } catch (sbErr) {
      console.warn("[PUT /api/ltpe] Supabase update skipped:", sbErr);
    }

    // 2. Update memory store
    const memIndex = memoryLtpeRegistrations.findIndex(
      (item) => item.id === id || (registrationNo && item.registrationNo === registrationNo)
    );
    if (memIndex !== -1) {
      memoryLtpeRegistrations[memIndex] = {
        ...memoryLtpeRegistrations[memIndex],
        studentName: studentName || memoryLtpeRegistrations[memIndex].studentName,
        parentName: parentName || memoryLtpeRegistrations[memIndex].parentName,
        parentPhone: actualPhone || memoryLtpeRegistrations[memIndex].parentPhone,
        phone: actualPhone || memoryLtpeRegistrations[memIndex].phone,
        studentPhone: studentPhone || memoryLtpeRegistrations[memIndex].studentPhone,
        currentClass: currentClass || memoryLtpeRegistrations[memIndex].currentClass,
        class: currentClass || memoryLtpeRegistrations[memIndex].class,
        school: school || memoryLtpeRegistrations[memIndex].school,
        city: city || memoryLtpeRegistrations[memIndex].city,
        status: status || memoryLtpeRegistrations[memIndex].status,
        examDate: examDate || memoryLtpeRegistrations[memIndex].examDate || "22 November 2026",
      };
    }

    return NextResponse.json({
      success: true,
      message: "LTPE registration updated successfully.",
    });
  } catch (error) {
    console.error("[PUT /api/ltpe]", error);
    return NextResponse.json({ error: "Failed to update registration." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    // 1. Verify admin authentication
    try {
      const userSupabase = await createClient();
      const {
        data: { user },
      } = await userSupabase.auth.getUser();

      if (!user) {
        return NextResponse.json(
          { error: "Unauthorized: Admin authentication required to delete records." },
          { status: 401 }
        );
      }
    } catch (authErr) {
      console.warn("[DELETE /api/ltpe] Auth verification skipped in development/fallback:", authErr);
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const registrationNo = searchParams.get("registrationNo");

    if (!id && !registrationNo) {
      return NextResponse.json(
        { error: "ID or Registration Number is required to delete." },
        { status: 400 }
      );
    }

    // 1. Delete from Supabase
    try {
      const supabase = await createAdminClient();
      let query = supabase.from("ltpe_registrations").delete();

      if (id && id.length > 20) {
        query = query.eq("id", id);
      } else if (registrationNo) {
        query = query.eq("registration_no", registrationNo);
      }

      const { error: sbDeleteErr } = await query;
      if (sbDeleteErr) {
        console.warn("[DELETE /api/ltpe] Supabase delete warning:", sbDeleteErr);
      }
    } catch (sbErr) {
      console.warn("[DELETE /api/ltpe] Supabase delete skipped:", sbErr);
    }

    // 2. Delete from memory store
    const memIndex = memoryLtpeRegistrations.findIndex(
      (item) => item.id === id || (registrationNo && item.registrationNo === registrationNo)
    );
    if (memIndex !== -1) {
      memoryLtpeRegistrations.splice(memIndex, 1);
    }

    return NextResponse.json({
      success: true,
      message: "LTPE registration deleted successfully.",
    });
  } catch (error) {
    console.error("[DELETE /api/ltpe]", error);
    return NextResponse.json({ error: "Failed to delete registration." }, { status: 500 });
  }
}
