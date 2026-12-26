import * as React from 'react'
import { LoaderCircle } from 'lucide-react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
const cn=(...args:Parameters<typeof clsx>)=>twMerge(clsx(...args))
const variants=cva('btn',{variants:{variant:{default:'btn-primary',outline:'btn-outline',ghost:'btn-ghost',destructive:'btn-destructive'},size:{default:'',sm:'btn-small',icon:'btn-icon'}},defaultVariants:{variant:'default',size:'default'}})
export function Button({className,variant,size,asChild=false,loading=false,loadingText,children,disabled,...props}:React.ComponentProps<'button'>&VariantProps<typeof variants>&{asChild?:boolean;loading?:boolean;loadingText?:string}){
 const Comp=asChild?Slot:'button'
 return <Comp className={cn(variants({variant,size}),className)} {...props} disabled={disabled||loading} aria-busy={loading||undefined}>{asChild?children:loading?<><LoaderCircle className="ua-spin" size={16}/>{loadingText||children}</>:children}</Comp>
}
