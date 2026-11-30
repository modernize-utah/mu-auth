"use client";

import { useState } from "react";
import { useCreateNote, useNotes } from "@/hooks/use-notes";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NotesSkeleton } from "@/components/views/notes-skeleton";

export function NotesView() {
  const notes = useNotes();
  const createNote = useCreateNote();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  if (notes.isLoading) {
    return <NotesSkeleton />;
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Notes</h1>
        <p className="text-sm text-muted-foreground">Notes are stored only for the active tenant.</p>
      </div>

      {notes.isError ? (
        <Alert variant="destructive">
          <AlertTitle>Notes could not be loaded</AlertTitle>
          <AlertDescription>{notes.error.message}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>New note</CardTitle>
          <CardDescription>Saved through the backend-for-frontend.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              createNote.mutate(
                { title, body },
                {
                  onSuccess: () => {
                    setTitle("");
                    setBody("");
                  },
                },
              );
            }}
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor="note-title">Title</Label>
              <Input
                id="note-title"
                name="title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                maxLength={160}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="note-body">Body</Label>
              <Textarea
                id="note-body"
                name="body"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                rows={4}
              />
            </div>
            {createNote.isError ? (
              <Alert variant="destructive">
                <AlertTitle>Could not save</AlertTitle>
                <AlertDescription>{createNote.error.message}</AlertDescription>
              </Alert>
            ) : null}
            <Button type="submit" disabled={createNote.isPending}>
              {createNote.isPending ? "Saving" : "Save note"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {notes.data?.notes.length ? (
        <ul className="flex flex-col gap-3">
          {notes.data.notes.map((note) => (
            <li key={note.id}>
              <Card>
                <CardHeader>
                  <CardTitle>{note.title}</CardTitle>
                  <CardDescription>
                    <time dateTime={note.createdAt}>{new Date(note.createdAt).toLocaleString()}</time>
                  </CardDescription>
                </CardHeader>
                {note.body ? (
                  <CardContent>
                    <p className="text-sm whitespace-pre-wrap">{note.body}</p>
                  </CardContent>
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>No notes yet</CardTitle>
            <CardDescription>Create the first note for this tenant.</CardDescription>
          </CardHeader>
        </Card>
      )}
    </div>
  );
}
